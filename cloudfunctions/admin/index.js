const cloud = require('wx-server-sdk')

cloud.init({ env: 'cloud1-5gc7gk7ydbf26-4bz9ba7e871' })

const db = cloud.database()
const USERS = 'users'

async function getUserByOpenid(openid) {
  const { data } = await db.collection(USERS).where({ openid }).limit(1).get()
  return data[0] || null
}

exports.main = async (event) => {
  const action = event?.action || 'status'
  const { payload = {} } = event || {}
  const { OPENID } = cloud.getWXContext()

  try {
    if (action === 'status') {
      const userRecord = await getUserByOpenid(OPENID)
      const role = userRecord?.role || 'user'
      return {
        success: true,
        data: {
          role,
          profile: userRecord || null
        }
      }
    }

    if (action === 'verify') {
      const { account = '', password = '' } = payload
      if (account !== 'root' || password !== 'root') {
        return {
          success: false,
          error: '管理员账号或密码错误'
        }
      }

      const now = Date.now()
      let userRecord = await getUserByOpenid(OPENID)

      if (!userRecord) {
        const data = {
          openid: OPENID,
          nickname: '',
          avatar: '',
          role: 'admin',
          adminAccount: account,
          adminBoundAt: now,
          createdAt: now,
          updatedAt: now
        }
        const result = await db.collection(USERS).add({ data })
        userRecord = { _id: result._id, ...data }
      } else {
        await db.collection(USERS).doc(userRecord._id).update({
          data: {
            role: 'admin',
            adminAccount: account,
            adminBoundAt: now,
            updatedAt: now
          }
        })
        userRecord = {
          ...userRecord,
          role: 'admin',
          adminAccount: account,
          adminBoundAt: now,
          updatedAt: now
        }
      }

      return {
        success: true,
        message: '验证成功',
        data: {
          role: 'admin',
          profile: userRecord
        }
      }
    }

    return {
      success: false,
      error: `不支持的操作：${action}`
    }
  } catch (error) {
    console.error('admin cloud function error', error)
    return {
      success: false,
      error: error.message || '管理员身份校验失败'
    }
  }
}


