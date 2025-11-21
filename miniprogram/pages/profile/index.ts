const Toast = require('tdesign-miniprogram/toast/index') as any
import { oneTapLogin, getCachedProfile } from '../../utils/auth'

interface ChooseAvatarOption {
  success?: (res: { avatarUrl?: string }) => void
  fail?: () => void
}

Page({
  data: {
    user: {
      nickname: '未登录用户',
      avatar: '',
      avatarFileID: '',
      loggedIn: false
    },
    actionButtons: ['完善个人信息', '联系我们', '关于我们', '使用帮助']
  },

  onBack() {
    wx.navigateBack({ delta: 1 })
  },

  onLoad() {
    const cached = getCachedProfile()
    if (cached?.profile) {
      this.updateUserState({ ...cached.profile, openid: cached.openid }, false)
      if (cached.openid) {
        wx.setStorageSync('openid', cached.openid)
    }
    }
    this.fetchAvatarFromDB()
  },

  onShow() {
    const cached = getCachedProfile()
    if (cached?.profile) {
      this.updateUserState({ ...cached.profile, openid: cached.openid }, false)
    }
    this.fetchAvatarFromDB()
  },

  updateUserState(profile: Record<string, any>, persist = true) {
    const defaultAvatar = 'https://tdesign.gtimg.com/miniprogram/images/avatar1.png'
    const storageProfile = wx.getStorageSync('userProfile') || {}
    const avatarCandidate =
      profile.avatar ||
      profile.avatarUrl ||
      profile.avatarURL ||
      this.data.user.avatar ||
      storageProfile.avatar ||
      defaultAvatar
    const avatarFileID =
      profile.avatarFileID ||
      storageProfile.avatarFileID ||
      (profile.avatar && profile.avatar.startsWith('cloud://') ? profile.avatar : '') ||
      (profile.avatarUrl && profile.avatarUrl.startsWith('cloud://') ? profile.avatarUrl : '')
    const nickname = profile.nickname || profile.nickName || '微信用户'
    const openid = (profile as any).openid || wx.getStorageSync('openid') || ''
    console.log('[profile] updateUserState ->', { nickname, avatarCandidate, avatarFileID, openid })
    const finalAvatar = avatarCandidate || defaultAvatar
    this.setData({
      user: {
        nickname,
        avatar: finalAvatar,
        avatarFileID: avatarFileID || '',
        loggedIn: true
      }
    })
    if (persist) {
      wx.setStorageSync('userProfile', {
        nickname,
        avatar: finalAvatar,
        avatarFileID: avatarFileID || ''
      })
      if (openid) {
        wx.setStorageSync('openid', openid)
      }
    }
  },

  async ensureLogin(showToastMessage = true, includeAvatar = false) {
    try {
      wx.showLoading({ title: '登录中', mask: true })
      const { profile, openid } = await oneTapLogin()
      this.updateUserState({ ...profile, openid }, includeAvatar)
      wx.hideLoading()
      if (showToastMessage) {
        Toast({ context: this, selector: '#profile-toast', message: '登录成功' })
      }
      this.fetchAvatarFromDB()
    } catch (error) {
      wx.hideLoading()
      Toast({
        context: this,
        selector: '#profile-toast',
        icon: 'error',
        message: (error as Error).message || '登录失败，请稍后再试'
      })
      throw error
    }
  },

  async onLogin() {
    await this.ensureLogin(true, true)
  },

  async onAvatarTap() {
    try {
      if (!this.data.user.loggedIn) {
        await this.ensureLogin(false, true)
      }
    } catch {
        return
      }

    const chooseAvatar = (wx as any).chooseAvatar as
      | ((options: ChooseAvatarOption) => void)
      | undefined

    if (!chooseAvatar) {
      try {
        const { profile, openid } = await oneTapLogin()
        this.updateUserState({ ...profile, openid }, true)
        Toast({ context: this, selector: '#profile-toast', message: '已更新微信头像' })
        this.fetchAvatarFromDB()
    } catch (error) {
      Toast({
        context: this,
        selector: '#profile-toast',
        icon: 'error',
          message: (error as Error).message || '获取头像失败，请稍后重试'
      })
    }
      return
    }

    chooseAvatar({
      success: (res: any) => {
        if (res.avatarUrl) {
          this.setData({
            'user.avatar': res.avatarUrl,
            'user.loggedIn': true
          })
          this.persistUserState()
          Toast({ context: this, selector: '#profile-toast', message: '头像已更新' })
        } else {
          Toast({ context: this, selector: '#profile-toast', message: '未获取到头像信息' })
        }
      },
      fail: () => {
        Toast({ context: this, selector: '#profile-toast', message: '头像选择已取消' })
      }
    })
  },

  onActionTap(e: WechatMiniprogram.TouchEvent) {
    const { label } = e.currentTarget.dataset as { label?: string }
    if (label === '完善个人信息') {
      wx.navigateTo({ url: '/pages/profile/edit/index' })
      return
    }
    if (label === '联系我们') {
      wx.showModal({
        title: '联系我们',
        content: '可通过企业微信或邮箱 support@example.com 与我们联系。',
        showCancel: false,
        confirmText: '知道了'
      })
      return
    }
    if (label === '关于我们') {
      wx.showModal({
        title: '关于我们',
        content: '活动小程序由 TDesign Weixin 驱动，致力于提供活动预约与投稿的一体化体验。',
        showCancel: false,
        confirmText: '了解了'
      })
      return
    }
    Toast({
      context: this,
      selector: '#profile-toast',
      message: `${label || '该功能'}即将上线，敬请期待`
    })
  },

  persistUserState() {
    wx.setStorageSync('userProfile', {
      nickname: this.data.user.nickname,
      avatar: this.data.user.avatar || 'https://tdesign.gtimg.com/miniprogram/images/avatar1.png',
      avatarFileID: this.data.user.avatarFileID || ''
    })
  },

  fetchAvatarFromDB() {
    try {
      if (!wx.cloud) return
      const openid = wx.getStorageSync('openid')
      if (!openid) return
    const db = wx.cloud.database()
    db.collection('users')
      .where({
        openid
      } as any)
      .get()
      .then((res) => {
        console.log('[users] query result:', res.data)
        const record = Array.isArray(res.data) ? res.data[0] : res.data
        const avatar = record?.avatar || record?.avatarUrl || record?.avatarURL
        const nickname = record?.nickname || record?.nickName
        if (avatar || nickname) {
          this.updateUserState(
            {
              avatar: avatar || this.data.user.avatar,
              nickname: nickname || this.data.user.nickname,
              openid
            },
            true
          )
        }
      })
      .catch(() => {
        // ignore
      })
    } catch (error) {
      // ignore
    }
  }
})

