const Toast = require('tdesign-miniprogram/toast/index').default || require('tdesign-miniprogram/toast/index')

Page({
  data: {
    reservationId: '',
    title: '',
    datetime: '',
    code: '',
    qrImage: '',
    loading: false
  },

  onLoad(options = {}) {
    const reservationId = options.id || ''
    if (!reservationId) {
      Toast({ context: this, selector: '#certificate-toast', icon: 'error', message: '缺少预约信息' })
      setTimeout(() => {
        wx.navigateBack({ delta: 1 })
      }, 1500)
      return
    }
    this.setData({
      reservationId,
      title: options.title ? decodeURIComponent(options.title) : '预约事项',
      datetime: options.datetime ? decodeURIComponent(options.datetime) : '',
      code: options.code ? decodeURIComponent(options.code) : reservationId
    })
    this.loadQrCode()
  },

  onBack() {
    wx.navigateBack({ delta: 1 })
  },

  onCopyCode() {
    if (!this.data.code) return
    wx.setClipboardData({
      data: this.data.code,
      success: () => {
        Toast({ context: this, selector: '#certificate-toast', icon: 'success', message: '已复制编号' })
      },
      fail: () => {
        Toast({ context: this, selector: '#certificate-toast', icon: 'error', message: '复制失败' })
      }
    })
  },

  async loadQrCode() {
    if (!this.data.reservationId) return
    this.setData({ loading: true })
    wx.showLoading({ title: '生成中', mask: true })
    try {
      const accountInfo = wx.getAccountInfoSync ? wx.getAccountInfoSync() : null
      const envVersion = accountInfo?.miniProgram?.envVersion || 'release'
      const res = await wx.cloud.callFunction({
        name: 'qr',
        data: {
          reservationId: this.data.reservationId,
          envVersion
        }
      })
      wx.hideLoading()
      this.setData({ loading: false })
      if (!res.result?.success) {
        throw new Error(res.result?.error || '生成失败')
      }
      const tempURL = res.result.data?.tempFileURL
      if (!tempURL) {
        throw new Error('二维码地址无效')
      }
      this.setData({ qrImage: tempURL })
    } catch (error) {
      wx.hideLoading()
      this.setData({ loading: false })
      console.error('load qr error', error)
      Toast({ context: this, selector: '#certificate-toast', icon: 'error', message: error.message || '生成失败' })
    }
  }
})

