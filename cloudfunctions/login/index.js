const cloud = require('wx-server-sdk')

cloud.init({ env: 'cloud1-5gc7gk7ydbf26-4bz9ba7e871'})

const db = cloud.database()
const USERS = 'users'

exports.main = async (event) => {
  const { OPENID, APPID, UNIONID } = cloud.getWXContext()
  const action = event?.action || 'login'

  try {
    if (action === 'update') {
      const { nickname, avatar } = event?.payload || {}
      if (!nickname && !avatar) {
        return { success: false, error: '请提供昵称或头像以更新资料' }
      }
      const { data } = await db.collection(USERS).where({ openid: OPENID }).limit(1).get()
      if (!data[0]) {
        return { success: false, error: '用户尚未登录，无法更新资料' }
      }
      await db.collection(USERS).doc(data[0]._id).update({
        data: {
          ...(nickname ? { nickname } : {}),
          ...(avatar ? { avatar } : {}),
          updatedAt: Date.now()
        }
      })
      return {
        success: true,
        data: {
          openid: OPENID,
          profile: { ...data[0], nickname: nickname || data[0].nickname, avatar: avatar || data[0].avatar }
        }
      }
    }

    const userInfo = event?.userInfo || {}
    const { data } = await db.collection(USERS).where({ openid: OPENID }).limit(1).get()
    let userRecord = data[0]

    if (!userRecord) {
      const payload = {
        openid: OPENID,
        appId: APPID,
        unionid: UNIONID || '',
        nickname: userInfo.nickName || '微信用户',
        avatar: userInfo.avatarUrl || '',
        role: 'user',
        createdAt: Date.now(),
        updatedAt: Date.now()
      }
      const result = await db.collection(USERS).add({ data: payload })
      userRecord = { _id: result._id, ...payload }
    } else if (userInfo.nickName || userInfo.avatarUrl) {
      await db.collection(USERS).doc(userRecord._id).update({
        data: {
          nickname: userInfo.nickName || userRecord.nickname,
          avatar: userInfo.avatarUrl || userRecord.avatar,
          updatedAt: Date.now()
        }
      })
      userRecord = {
        ...userRecord,
        nickname: userInfo.nickName || userRecord.nickname,
        avatar: userInfo.avatarUrl || userRecord.avatar,
        updatedAt: Date.now()
      }
    }

    return {
      success: true,
      data: {
        openid: OPENID,
        appId: APPID,
        unionid: UNIONID || '',
        profile: userRecord
      }
    }
  } catch (error) {
    console.error('login cloud function error', error)
    return {
      success: false,
      error: error.message || '登录失败'
    }
  }
}

