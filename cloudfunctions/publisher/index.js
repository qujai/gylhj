const cloud = require('wx-server-sdk')

cloud.init({ env: 'cloud1-5gc7gk7ydbf26-4bz9ba7e871' })

const db = cloud.database()
const _ = db.command
const COLLECTION = 'publisher_records'
const RESERVATION_COLLECTION = 'reservations'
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
        return { success: false, error: '您没有管理员权限，无法发布内容' }
      }
      if (!payload.title || !payload.location || !payload.date || !payload.startTime || !payload.endTime) {
        return { success: false, error: '缺少必填字段' }
      }
      const data = {
        title: payload.title,
        description: payload.description || '',
        location: payload.location || '',
        date: payload.date,
        startTime: payload.startTime,
        endTime: payload.endTime,
        quota: payload.quota || 0,
        images: Array.isArray(payload.images) ? payload.images : [],
        openid: OPENID,
        createdAt: Date.now(),
        updatedAt: Date.now()
      }
      const res = await db.collection(COLLECTION).add({ data })
      return { success: true, data: { id: res._id } }
    }

    if (action === 'list') {
      const recordsRes = await db.collection(COLLECTION).orderBy('createdAt', 'desc').get()
      const records = recordsRes.data || []
      const enrich = await Promise.all(
        records.map(async (item) => {
          const { data: reservations } = await db
            .collection(RESERVATION_COLLECTION)
            .where({ publisherId: item._id, status: _.neq('cancelled') })
            .field({ people: true })
            .get()
          const reserved = reservations.reduce((sum, record) => sum + (record.people || 1), 0)
          const quota = item.quota || 0
          const remaining = quota ? Math.max(quota - reserved, 0) : null
          return {
            ...item,
            reserved,
            remaining
          }
        })
      )
      return { success: true, data: enrich }
    }

    if (action === 'detail') {
      if (!id) {
        return { success: false, error: '缺少预约ID' }
      }
      const doc = await db.collection(COLLECTION).doc(id).get()
      if (!doc.data) {
        return { success: false, error: '预约不存在' }
      }
      const { data: reservations } = await db
        .collection(RESERVATION_COLLECTION)
        .where({ publisherId: id, status: _.neq('cancelled') })
        .field({ people: true })
        .get()
      const reserved = reservations.reduce((sum, record) => sum + (record.people || 1), 0)
      return {
        success: true,
        data: {
          ...doc.data,
          reserved,
          remaining: doc.data.quota ? Math.max(doc.data.quota - reserved, 0) : null
        }
      }
    }

    if (action === 'delete') {
      if (!id) {
        return { success: false, error: '缺少预约ID' }
      }
      const role = await getUserRole(OPENID)
      if (role !== 'admin') {
        return { success: false, error: '您没有管理员权限，无法删除预约记录' }
      }
      const doc = await db.collection(COLLECTION).doc(id).get()
      if (!doc.data) {
        return { success: false, error: '预约记录不存在' }
      }
      
      // 强制删除：删除相关的所有预约记录
      const { data: reservations } = await db
        .collection(RESERVATION_COLLECTION)
        .where({ publisherId: id })
        .get()
      
      // 删除所有相关的预约记录
      if (reservations.length > 0) {
        const deletePromises = reservations.map((item) =>
          db.collection(RESERVATION_COLLECTION).doc(item._id).remove()
        )
        await Promise.all(deletePromises)
      }
      
      // 删除图片文件
      const images = Array.isArray(doc.data.images) ? doc.data.images : []
      const fileIDs = images
        .map((img) => img.fileID)
        .filter((fileId) => fileId && typeof fileId === 'string')
      if (fileIDs.length > 0) {
        try {
          await cloud.deleteFile({ fileList: fileIDs })
        } catch (error) {
          console.warn('delete files failed', error)
        }
      }
      
      // 删除记录
      await db.collection(COLLECTION).doc(id).remove()
      return { success: true, data: { deletedReservations: reservations.length } }
    }

    return { success: false, error: `不支持的 action: ${action}` }
  } catch (error) {
    console.error('publisher function error', error)
    return { success: false, error: error.message || '服务器异常' }
  }
}
