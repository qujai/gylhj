const cloud = require('wx-server-sdk')

cloud.init({ env: 'cloud1-5gc7gk7ydbf26-4bz9ba7e871' })

const db = cloud.database()
const USERS = 'users'

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const payload = event?.payload || {}
  const targetOpenid = event?.openid || OPENID

  if (!targetOpenid) {
    return { success: false, error: '缺少 openid' }
  }

  const updates = {}
  if (payload.avatar !== undefined) {
    updates.avatar = payload.avatar
    updates.avatarUrl = payload.avatar
    updates.avatarFileID = payload.avatar
  }
  if (payload.nickname !== undefined) {
    updates.nickname = payload.nickname
  }
  if (payload.phone !== undefined) {
    updates.phone = payload.phone
  }
  if (Object.keys(updates).length === 0) {
    return { success: false, error: '无可更新字段' }
  }
  updates.updatedAt = Date.now()

  try {
    const { data } = await db.collection(USERS).where({ openid: targetOpenid }).limit(1).get()
    let recordId = data[0]?._id
    if (!recordId) {
      const createdAt = Date.now()
      const res = await db.collection(USERS).add({
        data: {
          openid: targetOpenid,
          createdAt,
          role: 'user',
          ...updates
        }
      })
      recordId = res._id
    } else {
      await db.collection(USERS).doc(recordId).update({
        data: updates
      })
    }

    const latest = await db.collection(USERS).doc(recordId).get()
    return {
      success: true,
      data: latest.data
    }
  } catch (error) {
    console.error('updateUserProfile failed', error)
    return {
      success: false,
      error: error.message || '更新失败'
    }
  }
}


