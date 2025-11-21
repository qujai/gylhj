const cloud = require('wx-server-sdk')

cloud.init({ env: 'cloud1-5gc7gk7ydbf26-4bz9ba7e871' })

const db = cloud.database()
const COLLECTION = 'special_articles'
const USERS_COLLECTION = 'users'

async function getUserRole(openid) {
  const { data } = await db.collection(USERS_COLLECTION).where({ openid }).limit(1).field({ role: true }).get()
  return data[0]?.role || 'user'
}

exports.main = async (event) => {
  const { action = 'create', payload = {}, id } = event
  const { OPENID } = cloud.getWXContext()

  try {
    if (action === 'create') {
      const role = await getUserRole(OPENID)
      if (role !== 'admin') {
        return { success: false, error: '您没有管理员权限，无法发布活动专稿' }
      }
      // 验证必填字段
      const title = payload.title || ''
      const summary = payload.summary || ''
      const endDate = payload.endDate || ''
      
      if (!title.trim() || !summary.trim() || !endDate.trim()) {
        return { success: false, error: '缺少必填字段：请填写专稿主题、基本信息和结束日期' }
      }
      const cover = payload.cover || {}
      const data = {
        title: title.trim(),
        summary: summary.trim(),
        endDate: endDate.trim(),
        cover: {
          name: cover.name || '',
          fileID: cover.fileID || '',
          size: cover.size || 0,
          url: cover.url || ''
        },
        status: 'published',
        openid: OPENID,
        createdAt: Date.now(),
        updatedAt: Date.now()
      }
      const res = await db.collection(COLLECTION).add({ data })
      return { success: true, data: { id: res._id } }
    }

    if (action === 'list') {
      const { data } = await db.collection(COLLECTION).where({ status: 'published' }).orderBy('createdAt', 'desc').get()
      return { success: true, data }
    }

    if (action === 'myList') {
      const role = await getUserRole(OPENID)
      if (role !== 'admin') {
        return { success: false, error: '您没有管理员权限' }
      }
      const { data } = await db.collection(COLLECTION).where({ openid: OPENID, status: 'published' }).orderBy('createdAt', 'desc').get()
      return { success: true, data }
    }

    if (action === 'detail') {
      if (!id) {
        return { success: false, error: '缺少专稿ID' }
      }
      const doc = await db.collection(COLLECTION).doc(id).get()
      if (!doc.data) {
        return { success: false, error: '专稿记录不存在' }
      }
      return { success: true, data: doc.data }
    }

    if (action === 'delete') {
      if (!id) {
        return { success: false, error: '缺少专稿ID' }
      }
      const role = await getUserRole(OPENID)
      if (role !== 'admin') {
        return { success: false, error: '您没有管理员权限，无法删除专稿记录' }
      }
      const doc = await db.collection(COLLECTION).doc(id).get()
      if (!doc.data) {
        return { success: false, error: '专稿记录不存在' }
      }
      // 验证是否是该管理员发布的
      if (doc.data.openid !== OPENID) {
        return { success: false, error: '您只能删除自己发布的专稿' }
      }
      // 删除封面文件
      const cover = doc.data.cover || {}
      const coverFileID = cover.fileID || ''
      if (coverFileID && typeof coverFileID === 'string') {
        try {
          await cloud.deleteFile({ fileList: [coverFileID] }).catch(() => {})
        } catch (error) {
          console.warn('delete cover file failed', error)
        }
      }
      // 删除记录
      await db.collection(COLLECTION).doc(id).remove()
      return { success: true }
    }

    return { success: false, error: `不支持的 action: ${action}` }
  } catch (error) {
    console.error('specialArticle function error', error)
    return { success: false, error: error.message || '服务器异常' }
  }
}
