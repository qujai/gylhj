const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command
const RESERVATION_COLLECTION = 'reservations'
const PUBLISHER_COLLECTION = 'publisher_records'
const USERS_COLLECTION = 'users'

const ACTIONS = {
  CREATE: 'create',
  LIST: 'list',
  UPDATE_STATUS: 'updateStatus',
  CANCEL: 'cancel',
  REMOVE: 'remove',
  GET_DAILY_SETTINGS: 'getDailySettings',
  SAVE_DAILY_SETTINGS: 'saveDailySettings',
  GET_DAILY_TIME_SLOTS: 'getDailyTimeSlots'
}

const DAILY_SETTINGS_COLLECTION = 'daily_reservation_settings'

const REQUIRED_FIELDS = ['eventId', 'name', 'phone']

function buildResponse(success, data = null, error = null) {
  return {
    success,
    data,
    error
  }
}

function validatePayload(payload) {
  const missing = REQUIRED_FIELDS.filter((key) => !payload[key])
  if (missing.length) {
    return `缺少必填字段：${missing.join(', ')}`
  }
  if (!/^1\d{10}$/.test(payload.phone)) {
    return '手机号格式不正确'
  }
  if (payload.people && (payload.people < 1 || payload.people > 10)) {
    return '到场人数需在 1-10 之间'
  }
  return null
}

async function getUserRole(openid) {
  const { data } = await db.collection(USERS_COLLECTION).where({ openid }).limit(1).field({ role: true }).get()
  return data[0]?.role || 'user'
}

exports.main = async (event) => {
  const { action = ACTIONS.CREATE } = event
  const { OPENID } = cloud.getWXContext()

  try {
    switch (action) {
      case ACTIONS.CREATE: {
        const payload = {
          ...event.payload,
          openid: OPENID,
          status: 'pending',
          createdAt: Date.now(),
          updatedAt: Date.now()
        }
        
        // 判断预约类型
        const isDaily = payload.type === 'daily'
        const isEmergency = payload.type === 'emergency'
        
        if (isDaily || isEmergency) {
          // 日常预约/紧急增项：需要 name, phone, matter, date, startTime, endTime
          if (!payload.name || !payload.phone || !payload.matter || !payload.date || !payload.startTime || !payload.endTime) {
            const typeName = isEmergency ? '紧急增项' : '日常预约'
            return buildResponse(false, null, `${typeName}缺少必填字段：姓名、电话、预约事项、日期、时间段`)
          }
          if (!/^1\d{10}$/.test(payload.phone)) {
            return buildResponse(false, null, '手机号格式不正确')
          }
          
          // 验证结束时间必须晚于开始时间
          const [startHour, startMin] = payload.startTime.split(':').map(Number)
          const [endHour, endMin] = payload.endTime.split(':').map(Number)
          const startTotal = startHour * 60 + startMin
          const endTotal = endHour * 60 + endMin
          if (startTotal >= endTotal) {
            return buildResponse(false, null, '结束时间必须晚于开始时间')
          }
          
          // 设置预约类型和字段
          payload.type = isEmergency ? 'emergency' : 'daily'
          payload.code = isEmergency ? `E${Date.now()}` : `D${Date.now()}`
          payload.publisherId = ''
          payload.publisherTitle = payload.matter
          payload.publisherDate = payload.date
          payload.publisherStartTime = payload.startTime
          payload.publisherEndTime = payload.endTime
          payload.publisherLocation = ''
        } else {
          // 原有逻辑：专稿预约
          const message = validatePayload(payload)
          if (message) {
            return buildResponse(false, null, message)
          }

          const publisherId = payload.publisherId || payload.eventId
          if (!publisherId) {
            return buildResponse(false, null, '缺少关联的发布信息')
          }

          const publisherDoc = await db.collection(PUBLISHER_COLLECTION).doc(publisherId).get()
          if (!publisherDoc.data) {
            return buildResponse(false, null, '预约事项不存在或已下架')
          }

          const publisher = publisherDoc.data

          const { data: existing } = await db
            .collection(RESERVATION_COLLECTION)
            .where({ publisherId, status: _.neq('cancelled') })
            .field({ people: true })
            .get()

          const alreadyBooked = existing.reduce((sum, item) => sum + (item.people || 1), 0)
          const requestedPeople = payload.people || 1
          const quota = publisher.quota || 0

          if (quota && alreadyBooked + requestedPeople > quota) {
            return buildResponse(false, null, '很抱歉，名额已满')
          }

          payload.publisherId = publisherId
          payload.publisherTitle = publisher.title
          payload.publisherDate = publisher.date
          payload.publisherStartTime = publisher.startTime
          payload.publisherEndTime = publisher.endTime
          payload.publisherLocation = publisher.location || ''
          payload.publisherCover = Array.isArray(publisher.images) && publisher.images.length
            ? publisher.images[0].url || publisher.images[0].fileID || ''
            : ''
          payload.publisherQuota = quota
          payload.publisherReserved = alreadyBooked
          payload.code = `R${Date.now()}`
        }

        const result = await db.collection(RESERVATION_COLLECTION).add({ data: payload })
        const remaining = (isDaily || isEmergency) ? null : (payload.publisherQuota ? payload.publisherQuota - (payload.publisherReserved || 0) - (payload.people || 1) : null)
        return buildResponse(true, { id: result._id, remaining })
      }
      case ACTIONS.LIST: {
        const { status, publisherId } = event
        const role = await getUserRole(OPENID)
        const where = role === 'admin' ? {} : { openid: OPENID }
        if (status) {
          where.status = status
        }
        if (publisherId) {
          where.publisherId = publisherId
        }
        const { data } = await db
          .collection(RESERVATION_COLLECTION)
          .where(where)
          .orderBy('createdAt', 'desc')
          .limit(role === 'admin' ? 500 : 100)
          .get()
        return buildResponse(true, data)
      }
      case ACTIONS.UPDATE_STATUS: {
        const { reservationId, status, remark } = event
        if (!reservationId || !status) {
          return buildResponse(false, null, 'reservationId 与 status 均为必填')
        }
        const allowedStatuses = ['pending', 'approved', 'cancelled', 'verified']
        if (!allowedStatuses.includes(status)) {
          return buildResponse(false, null, '状态值不合法')
        }
        const role = await getUserRole(OPENID)
        if (role !== 'admin') {
          return buildResponse(false, null, '仅管理员可更新预约状态')
        }
        const updateData = {
          status,
          adminRemark: remark || '',
          updatedAt: Date.now()
        }
        if (status === 'verified') {
          updateData.verifiedAt = Date.now()
          updateData.verifiedBy = OPENID
        }
        await db
          .collection(RESERVATION_COLLECTION)
          .doc(reservationId)
          .update({
            data: updateData
          })
        return buildResponse(true)
      }
      case ACTIONS.CANCEL: {
        const { reservationId } = event
        if (!reservationId) {
          return buildResponse(false, null, 'reservationId 必填')
        }
        const [role, reservationDoc] = await Promise.all([
          getUserRole(OPENID),
          db.collection(RESERVATION_COLLECTION).doc(reservationId).get()
        ])
        if (!reservationDoc.data) {
          return buildResponse(false, null, '预约记录不存在')
        }
        if (role !== 'admin' && reservationDoc.data.openid !== OPENID) {
          return buildResponse(false, null, '无权取消他人的预约')
        }
        await db
          .collection(RESERVATION_COLLECTION)
          .doc(reservationId)
          .update({
            data: {
              status: 'cancelled',
              updatedAt: Date.now(),
              cancelledBy: OPENID
            }
          })
        return buildResponse(true)
      }
      case ACTIONS.REMOVE: {
        const { reservationId } = event
        if (!reservationId) {
          return buildResponse(false, null, 'reservationId 必填')
        }
        const role = await getUserRole(OPENID)
        if (role === 'admin') {
          const result = await db.collection(RESERVATION_COLLECTION).doc(reservationId).remove()
          if (!result.stats || result.stats.removed === 0) {
            return buildResponse(false, null, '记录不存在')
          }
          return buildResponse(true)
        }
        const result = await db
          .collection(RESERVATION_COLLECTION)
          .where({ _id: reservationId, openid: OPENID })
          .remove()
        if (!result.stats || result.stats.removed === 0) {
          return buildResponse(false, null, '记录不存在或无权限删除')
        }
        return buildResponse(true)
      }
      case ACTIONS.GET_DAILY_SETTINGS: {
        // 获取日常预约时间配置
        const role = await getUserRole(OPENID)
        if (role !== 'admin') {
          return buildResponse(false, null, '仅管理员可查看配置')
        }
        const { data } = await db
          .collection(DAILY_SETTINGS_COLLECTION)
          .orderBy('date', 'asc')
          .get()
        // 转换为以日期为key的对象
        const configs = {}
        data.forEach((item) => {
          configs[item.date] = {
            date: item.date,
            enabled: item.enabled || false,
            timeSlots: item.timeSlots || []
          }
        })
        return buildResponse(true, configs)
      }
      case ACTIONS.SAVE_DAILY_SETTINGS: {
        // 保存日常预约时间配置
        const role = await getUserRole(OPENID)
        if (role !== 'admin') {
          return buildResponse(false, null, '仅管理员可保存配置')
        }
        const { configs } = event
        if (!configs || typeof configs !== 'object') {
          return buildResponse(false, null, '配置数据格式错误')
        }
        
        // 将配置对象转换为数组
        const configArray = Object.keys(configs).map((date) => ({
          date,
          enabled: configs[date].enabled || false,
          timeSlots: Array.isArray(configs[date].timeSlots) ? configs[date].timeSlots : [],
          updatedAt: Date.now()
        }))
        
        // 先删除所有现有配置
        const existingRes = await db.collection(DAILY_SETTINGS_COLLECTION).get()
        if (existingRes.data && existingRes.data.length > 0) {
          const deletePromises = existingRes.data.map((item) =>
            db.collection(DAILY_SETTINGS_COLLECTION).doc(item._id).remove()
          )
          await Promise.all(deletePromises)
        }
        
        // 插入新配置（批量）
        if (configArray.length > 0) {
          // 使用 Promise.all 并发插入
          const addPromises = configArray.map((config) =>
            db.collection(DAILY_SETTINGS_COLLECTION).add({ data: config })
          )
          await Promise.all(addPromises)
        }
        
        return buildResponse(true, { message: '配置已保存' })
      }
      case ACTIONS.GET_DAILY_TIME_SLOTS: {
        // 获取指定日期的可用时间段（用户使用）
        const { date } = event
        if (!date) {
          return buildResponse(false, null, '日期必填')
        }
        
        // 获取该日期的配置
        const { data } = await db
          .collection(DAILY_SETTINGS_COLLECTION)
          .where({ date })
          .limit(1)
          .get()
        
        if (!data || data.length === 0) {
          // 没有配置，返回空数组
          return buildResponse(true, { enabled: false, timeSlots: [] })
        }
        
        const config = data[0]
        if (!config.enabled) {
          return buildResponse(true, { enabled: false, timeSlots: [] })
        }
        
        // 获取该日期已预约的数量（仅统计日常预约，紧急增项不计入配额）
        const { data: reservations } = await db
          .collection(RESERVATION_COLLECTION)
          .where({
            type: 'daily',
            publisherDate: date,
            status: _.neq('cancelled')
          })
          .get()
        
        // 计算每个时段的剩余名额
        const timeSlots = (config.timeSlots || []).map((slot) => {
          const booked = reservations.filter((r) => r.publisherStartTime === slot.start && r.publisherEndTime === slot.end).length
          const remaining = Math.max((slot.quota || 0) - booked, 0)
          const now = new Date()
          const selectedDate = new Date(date)
          const isToday = selectedDate.toDateString() === now.toDateString()
          const [startHour, startMin] = slot.start.split(':').map(Number)
          let status = 'available'
          
          if (!slot.enabled) {
            status = 'disabled'
          } else if (isToday) {
            const currentHour = now.getHours()
            const currentMin = now.getMinutes()
            if (startHour < currentHour || (startHour === currentHour && startMin <= currentMin)) {
              status = 'ended'
            } else if (remaining <= 0) {
              status = 'full'
            }
          } else if (remaining <= 0) {
            status = 'full'
          }
          
          return {
            id: slot.id || `${date}_${slot.start}_${slot.end}`,
            start: slot.start,
            end: slot.end,
            remaining,
            quota: slot.quota || 0,
            status
          }
        })
        
        return buildResponse(true, { enabled: true, timeSlots })
      }
      default:
        return buildResponse(false, null, `不支持的 action：${action}`)
    }
  } catch (error) {
    console.error('reservation cloud function error', error)
    return buildResponse(false, null, error.message || '服务器异常')
  }
}

