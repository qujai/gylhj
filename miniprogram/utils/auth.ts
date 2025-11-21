export interface LoginResult {
  openid: string
  profile: any
}

export async function oneTapLogin(): Promise<LoginResult> {
  if (!wx.cloud) {
    throw new Error('当前基础库不支持云开发，请升级微信版本')
  }

  const { userInfo } = await wx.getUserProfile({
    desc: '用于完善预约和投稿信息'
  })

  const result = await wx.cloud.callFunction({
    name: 'login',
    data: { action: 'login', userInfo }
  })

  if (!result.result?.success) {
    throw new Error(result.result?.error || '登录失败，请稍后再试')
  }

  const { openid, profile } = result.result.data
  saveProfile(openid, profile)

  return { openid, profile }
}

export async function updateProfile(payload: { nickname?: string; avatar?: string }) {
  const res = await wx.cloud.callFunction({
    name: 'login',
    data: { action: 'update', payload }
  })
  if (!res.result?.success) {
    throw new Error(res.result?.error || '更新失败')
  }
  const { openid, profile } = res.result.data
  saveProfile(openid, profile)
  return { openid, profile }
}

function saveProfile(openid: string, profile: any) {
  const data = {
    nickname: profile.nickname || '微信用户',
    avatar: profile.avatar || '',
    role: profile.role || '普通用户',
    phone: profile.phone || ''
  }
  wx.setStorageSync('userProfile', data)
  wx.setStorageSync('openid', openid)
}

export function getCachedProfile() {
  try {
    const profile = wx.getStorageSync('userProfile')
    const openid = wx.getStorageSync('openid')
    if (profile && openid) {
      return { openid, profile }
    }
  } catch (error) {
    console.warn('读取缓存用户信息失败', error)
  }
  return null
}

