const cloud = require('wx-server-sdk')

cloud.init({ env: 'cloud1-5gc7gk7ydbf26-4bz9ba7e871' })

const db = cloud.database()
const COLLECTION = 'award_records'

const ACTIONS = {
  SUBMIT: 'submit',
  LIST: 'list',
  REMOVE: 'remove'
}

function buildResponse(success, data = null, error = null) {
  return { success, data, error }
}

exports.main = async (event) => {
  const { action = ACTIONS.SUBMIT, payload = {} } = event
  const { OPENID } = cloud.getWXContext()

  try {
    switch (action) {
      case ACTIONS.SUBMIT: {
        const title = (payload.title || '').trim()
        const description = (payload.description || '').trim()
        const date = payload.date || new Date().toISOString().slice(0, 10)
        const files = Array.isArray(payload.files) ? payload.files : []

        if (!title) {
          return buildResponse(false, null, '获奖主题不能为空')
        }
        if (!files.length) {
          return buildResponse(false, null, '请上传至少一份素材')
        }

        const safeFiles = files.map((item) => ({
          name: item.name || '',
          fileID: item.fileID || '',
          url: item.url || '',
          size: item.size || 0,
          fileType: item.fileType || ''
        }))

        const result = await db.collection(COLLECTION).add({
          data: {
            title,
            description,
            date,
            files: safeFiles,
            openid: OPENID,
            createdAt: Date.now()
          }
        })

        return buildResponse(true, { id: result._id })
      }
      case ACTIONS.LIST: {
        // 查询所有历史记录，最多返回1000条（数据库单次查询最大限制）
        const { data } = await db
          .collection(COLLECTION)
          .where({ openid: OPENID })
          .orderBy('createdAt', 'desc')
          .limit(1000)
          .get()
        return buildResponse(true, data)
      }
      case ACTIONS.REMOVE: {
        const { id } = event
        if (!id) {
          return buildResponse(false, null, 'id 必填')
        }
        const doc = await db.collection(COLLECTION).doc(id).get()
        if (!doc.data || doc.data.openid !== OPENID) {
          return buildResponse(false, null, '无权删除该记录')
        }
        await db.collection(COLLECTION).doc(id).remove()
        const fileIds = Array.isArray(doc.data.files)
          ? doc.data.files
              .map((item) => (item && typeof item.fileID === 'string' ? item.fileID : ''))
              .filter((fid) => fid.startsWith('cloud://'))
          : []
        if (fileIds.length) {
          try {
            await cloud.deleteFile({ fileList: fileIds })
          } catch (error) {
            console.warn('award remove delete files failed', error)
          }
        }
        return buildResponse(true)
      }
      default:
        return buildResponse(false, null, `不支持的 action：${action}`)
    }
  } catch (error) {
    console.error('award cloud function error', error)
    return buildResponse(false, null, error.message || '服务器异常')
  }
}


