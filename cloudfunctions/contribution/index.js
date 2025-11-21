const cloud = require('wx-server-sdk')

cloud.init({ env: 'cloud1-5gc7gk7ydbf26-4bz9ba7e871' })

const db = cloud.database()
const CONTRIBUTION_COLLECTION = 'contributions'
const CONTRIBUTION_META_COLLECTION = 'contribution_meta'
const _ = db.command
const MAX_RECORDS_PER_TYPE = 30

const ACTIONS = {
  SUBMIT: 'submit',
  LIST: 'list',
  DETAIL: 'detail',
  UPDATE_STATUS: 'updateStatus',
  LIST_BY_SPECIAL: 'listBySpecial',
  EXPORT_BY_SPECIAL: 'exportBySpecial',
  EXPORT_DAILY: 'exportDaily'
}

const REQUIRED_FIELDS = ['title', 'name', 'gradeClass', 'phone', 'description']

function buildResponse(success, data = null, error = null) {
  return { success, data, error }
}

function validatePayload(payload) {
  const missing = REQUIRED_FIELDS.filter((key) => !payload[key])
  if (missing.length) {
    return `缺少必填字段：${missing.join(', ')}`
  }
  if (!/^1\d{10}$/.test(payload.phone)) {
    return '手机号格式不正确'
  }
  return null
}

exports.main = async (event) => {
  const { action = ACTIONS.SUBMIT } = event
  const { OPENID } = cloud.getWXContext()

  try {
    switch (action) {
      case ACTIONS.SUBMIT: {
        const meta = event.payload || {}
        const payload = {
          title: meta.title || '',
          name: meta.name || '',
          gradeClass: meta.gradeClass || '',
          phone: meta.phone || '',
          description: meta.description || '',
          files: Array.isArray(meta.files) ? meta.files : [],
          type: meta.type === 'special' ? 'special' : 'daily',
          specialArticleId: meta.specialArticleId || '',
          openid: OPENID,
          status: 'pending',
          reviewerRemark: '',
          createdAt: Date.now(),
          updatedAt: Date.now()
        }
        const message = validatePayload(payload)
        if (message) {
          return buildResponse(false, null, message)
        }
        let storedFiles = []
        if (payload.files.length) {
          storedFiles = payload.files.map((item) => ({
            name: item.name || '',
            fileID: item.fileID || '',
            size: item.size || 0,
            url: item.url || ''
          }))
        }
        const result = await db.collection(CONTRIBUTION_COLLECTION).add({ data: payload })
        await db.collection(CONTRIBUTION_META_COLLECTION).add({
          data: {
            contributionId: result._id,
            openid: OPENID,
            files: storedFiles,
            createdAt: Date.now()
          }
        })
        await cleanupOverflowRecords(OPENID, payload.type)
        return buildResponse(true, { id: result._id })
      }
      case ACTIONS.LIST: {
        const { status, type } = event
        const where = { openid: OPENID }
        if (status) {
          where.status = status
        }
        if (type) {
          where.type = type
        }
        // 查询所有历史记录，最多返回1000条（数据库单次查询最大限制）
        const { data } = await db
          .collection(CONTRIBUTION_COLLECTION)
          .where(where)
          .orderBy('createdAt', 'desc')
          .limit(1000)
          .get()
        return buildResponse(true, data)
      }
      case ACTIONS.DETAIL: {
        const { id } = event
        if (!id) {
          return buildResponse(false, null, 'id 必填')
        }
        const result = await db.collection(CONTRIBUTION_COLLECTION).doc(id).get()
        if (!result.data || (!event.allowAdmin && result.data.openid !== OPENID)) {
          return buildResponse(false, null, '无权限查看该投稿')
        }
        return buildResponse(true, result.data)
      }
      case ACTIONS.UPDATE_STATUS: {
        const { id, status, remark } = event
        if (!id || !status) {
          return buildResponse(false, null, 'id 与 status 均为必填')
        }
        await db
          .collection(CONTRIBUTION_COLLECTION)
          .doc(id)
          .update({
            data: {
              status,
              reviewerRemark: remark || '',
              updatedAt: Date.now()
            }
          })
        return buildResponse(true)
      }
      case ACTIONS.LIST_BY_SPECIAL: {
        const { specialArticleIds } = event
        if (!Array.isArray(specialArticleIds) || specialArticleIds.length === 0) {
          return buildResponse(true, [])
        }
        const { data } = await db
          .collection(CONTRIBUTION_COLLECTION)
          .where({
            specialArticleId: db.command.in(specialArticleIds),
            type: 'special'
          })
          .orderBy('createdAt', 'desc')
          .limit(1000)
          .get()
        return buildResponse(true, data)
      }
      case ACTIONS.EXPORT_BY_SPECIAL: {
        const { specialArticleId } = event
        if (!specialArticleId) {
          return buildResponse(false, null, '专稿ID必填')
        }
        // 验证用户权限：必须是该专稿的发布者
        const articleRes = await db.collection('special_articles').doc(specialArticleId).get()
        if (!articleRes.data) {
          return buildResponse(false, null, '专稿不存在')
        }
        if (articleRes.data.openid !== OPENID) {
          return buildResponse(false, null, '无权限导出该专稿的投稿记录')
        }
        // 获取该专稿的所有投稿记录
        const contributionsRes = await db
          .collection(CONTRIBUTION_COLLECTION)
          .where({
            specialArticleId: specialArticleId,
            type: 'special'
          })
          .get()
        const contributions = contributionsRes.data || []
        if (contributions.length === 0) {
          return buildResponse(false, null, '还没有投稿记录')
        }
        // 收集所有文件
        const allFiles = []
        const articleTitle = articleRes.data.title || '未知专稿'
        contributions.forEach((contrib) => {
          const folderName = `${contrib.name || '投稿人'}_${new Date(contrib.createdAt).toISOString().split('T')[0]}`
          if (contrib.files && Array.isArray(contrib.files) && contrib.files.length > 0) {
            contrib.files.forEach((file) => {
              if (file.fileID) {
                allFiles.push({
                  fileID: file.fileID,
                  name: file.name || '文件',
                  folderName: `${folderName}/${file.name || '文件'}`,
                  size: file.size || 0
                })
              }
            })
          }
        })
        if (allFiles.length === 0) {
          return buildResponse(false, null, '没有可导出的文件')
        }
        // 使用 jszip 打包文件
        const JSZip = require('jszip')
        const zip = new JSZip()
        // 下载所有文件并添加到 zip
        const downloadPromises = allFiles.map(async (fileInfo) => {
          try {
            // 下载云存储文件
            const downloadRes = await cloud.downloadFile({
              fileID: fileInfo.fileID
            })
            const buffer = downloadRes.fileContent
            zip.file(fileInfo.folderName, buffer)
          } catch (error) {
            console.error(`下载文件失败: ${fileInfo.name}`, error)
            // 继续处理其他文件，不中断
          }
        })
        await Promise.all(downloadPromises)
        // 生成 zip 文件
        const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' })
        // 上传到云存储
        const timestamp = Date.now()
        const zipFileName = `contributions_export_${timestamp}.zip`
        const uploadRes = await cloud.uploadFile({
          cloudPath: `exports/${zipFileName}`,
          fileContent: zipBuffer
        })
        // 获取临时下载链接（有效期2小时）
        const tempRes = await cloud.getTempFileURL({
          fileList: [uploadRes.fileID]
        })
        const downloadURL = tempRes.fileList && tempRes.fileList[0] ? tempRes.fileList[0].tempFileURL : ''
        if (!downloadURL) {
          return buildResponse(false, null, '生成下载链接失败')
        }
        return buildResponse(true, {
          downloadURL,
          fileName: zipFileName,
          fileCount: allFiles.length,
          contributionCount: contributions.length
        })
      }
      case ACTIONS.EXPORT_DAILY: {
        // 获取所有日常投稿记录
        const contributionsRes = await db
          .collection(CONTRIBUTION_COLLECTION)
          .where({
            type: 'daily'
          })
          .get()
        const contributions = contributionsRes.data || []
        if (contributions.length === 0) {
          return buildResponse(false, null, '还没有日常投稿记录')
        }
        // 收集所有文件
        const allFiles = []
        contributions.forEach((contrib) => {
          const folderName = `${contrib.title || '投稿'}_${contrib.name || '投稿人'}_${new Date(contrib.createdAt).toISOString().split('T')[0]}`
          if (contrib.files && Array.isArray(contrib.files) && contrib.files.length > 0) {
            contrib.files.forEach((file) => {
              if (file.fileID) {
                allFiles.push({
                  fileID: file.fileID,
                  name: file.name || '文件',
                  folderName: `${folderName}/${file.name || '文件'}`,
                  size: file.size || 0
                })
              }
            })
          }
        })
        if (allFiles.length === 0) {
          return buildResponse(false, null, '没有可导出的文件')
        }
        // 使用 jszip 打包文件
        const JSZip = require('jszip')
        const zip = new JSZip()
        // 下载所有文件并添加到 zip
        const downloadPromises = allFiles.map(async (fileInfo) => {
          try {
            // 下载云存储文件
            const downloadRes = await cloud.downloadFile({
              fileID: fileInfo.fileID
            })
            const buffer = downloadRes.fileContent
            zip.file(fileInfo.folderName, buffer)
          } catch (error) {
            console.error(`下载文件失败: ${fileInfo.name}`, error)
            // 继续处理其他文件，不中断
          }
        })
        await Promise.all(downloadPromises)
        // 生成 zip 文件
        const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' })
        // 上传到云存储
        const timestamp = Date.now()
        const zipFileName = `daily_contributions_export_${timestamp}.zip`
        const uploadRes = await cloud.uploadFile({
          cloudPath: `exports/${zipFileName}`,
          fileContent: zipBuffer
        })
        // 获取临时下载链接（有效期2小时）
        const tempRes = await cloud.getTempFileURL({
          fileList: [uploadRes.fileID]
        })
        const downloadURL = tempRes.fileList && tempRes.fileList[0] ? tempRes.fileList[0].tempFileURL : ''
        if (!downloadURL) {
          return buildResponse(false, null, '生成下载链接失败')
        }
        return buildResponse(true, {
          downloadURL,
          fileName: zipFileName,
          fileCount: allFiles.length,
          contributionCount: contributions.length
        })
      }
      default:
        return buildResponse(false, null, `不支持的 action：${action}`)
    }
  } catch (error) {
    console.error('contribution cloud function error', error)
    return buildResponse(false, null, error.message || '服务器异常')
  }
}

async function cleanupOverflowRecords(openid, type) {
  try {
    const overflowRes = await db
      .collection(CONTRIBUTION_COLLECTION)
      .where({ openid, type })
      .orderBy('createdAt', 'desc')
      .skip(MAX_RECORDS_PER_TYPE)
      .limit(1000)
      .field({ _id: true })
      .get()

    const overflowIds = overflowRes.data?.map((item) => item._id) || []
    if (!overflowIds.length) return

    await db.collection(CONTRIBUTION_COLLECTION).where({ _id: _.in(overflowIds) }).remove()
    await db.collection(CONTRIBUTION_META_COLLECTION).where({ contributionId: _.in(overflowIds) }).remove()
  } catch (err) {
    console.error('cleanupOverflowRecords error', err)
  }
}

