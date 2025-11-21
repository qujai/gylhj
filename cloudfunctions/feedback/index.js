const cloud = require('wx-server-sdk')

cloud.init({ env: 'cloud1-5gc7gk7ydbf26-4bz9ba7e871' })

const db = cloud.database()
const COLLECTION = 'feedback_records'

const ACTIONS = {
  SUBMIT: 'submit',
  LIST: 'list',
  DETAIL: 'detail'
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
        const name = (payload.name || '').trim()
        const content = (payload.content || '').trim()
        if (!name) {
          return buildResponse(false, null, '姓名不能为空')
        }
        if (!content) {
          return buildResponse(false, null, '反馈内容不能为空')
        }
        const record = {
          name,
          content,
          openid: OPENID,
          createdAt: Date.now()
        }
        const res = await db.collection(COLLECTION).add({ data: record })
        return buildResponse(true, { id: res._id })
      }
      case ACTIONS.LIST: {
        // 查询所有反馈记录（管理员可见所有用户的反馈），最多返回1000条
        const { data } = await db
          .collection(COLLECTION)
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
        const res = await db.collection(COLLECTION).doc(id).get()
        if (!res.data) {
          return buildResponse(false, null, '反馈不存在')
        }
        return buildResponse(true, res.data)
      }
      default:
        return buildResponse(false, null, `不支持的 action：${action}`)
    }
  } catch (error) {
    console.error('feedback cloud function error', error)
    return buildResponse(false, null, error.message || '服务器异常')
  }
}


