import Toast from 'tdesign-miniprogram/toast/index'

interface MenuItem {
  text: string
  icon: string
  url?: string
  action?: 'scan'
}

Page({
  data: {
    menuItems: [
      { text: '云发布', icon: 'cloud-upload', url: '/pages/publish/index' },
      { text: '预约核销', icon: 'check-rectangle', action: 'scan' },
      { text: '反馈记录', icon: 'chat', url: '/pages/management/feedback/index' },
      { text: '预约处理', icon: 'calendar-edit', url: '/pages/reservation/settings/index' }
    ] as MenuItem[],
    isAdmin: false,
    adminDialogVisible: false,
    adminSubmitting: false,
    adminForm: {
      account: '',
      password: ''
    },
    adminError: ''
  },

  onLoad() {
    this.checkAdminStatus()
  },

  async checkAdminStatus() {
    try {
      const res = await wx.cloud.callFunction({
        name: 'admin',
        data: { action: 'status' }
      })
      const result = (res.result || {}) as { success?: boolean; data?: any }
      if (!result?.success) {
        this.showAdminDialog()
        return
      }
      const role = result.data?.role
      const isAdmin = role === 'admin'
      this.setData({ isAdmin })
      if (!isAdmin) {
        this.showAdminDialog()
      }
    } catch (error) {
      console.warn('checkAdminStatus error', error)
      this.showAdminDialog()
    }
  },

  showAdminDialog() {
    this.resetAdminForm()
    this.setData({ adminDialogVisible: true })
  },

  resetAdminForm() {
    this.setData({
      'adminForm.account': '',
      'adminForm.password': '',
      adminError: '',
      adminSubmitting: false
    })
  },

  onAdminFieldInput(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const field = e.currentTarget.dataset.field as 'account' | 'password'
    if (!field) return
    this.setData({
      [`adminForm.${field}`]: e.detail.value,
      ...(this.data.adminError ? { adminError: '' } : {})
    })
  },

  onAdminFieldChange(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const field = e.currentTarget.dataset.field as 'account' | 'password'
    if (!field) return
    this.setData({
      [`adminForm.${field}`]: e.detail.value,
      ...(this.data.adminError ? { adminError: '' } : {})
    })
  },

  onAdminDialogCancel() {
    this.resetAdminForm()
    this.setData({ adminDialogVisible: false })
    wx.navigateBack({ delta: 1 })
  },

  onAdminDialogConfirm() {
    const { account, password } = this.data.adminForm
    if (!account || !password) {
      this.setData({ adminError: '请输入管理员账号和密码' })
      return
    }
    this.setData({ adminSubmitting: true, adminError: '' })
    wx.cloud
      .callFunction({
        name: 'admin',
        data: {
          action: 'verify',
          payload: { account, password }
        }
      })
      .then((res) => {
        const result = (res.result || {}) as { success?: boolean; error?: string }
        if (!result?.success) {
          throw new Error(result?.error || '管理员身份校验失败')
        }
        this.setData({
          isAdmin: true,
          adminDialogVisible: false,
          adminSubmitting: false
        })
        this.resetAdminForm()
        this.checkAdminStatus()
        Toast({ context: this, selector: '#management-toast', icon: 'success', message: '欢迎管理员' })
      })
      .catch((error: Error) => {
        console.warn('admin verify failed', error)
        const toastMessage =
          error.message === '管理员账号或密码错误' ? '您不是管理员无法操作' : error.message || '管理员身份校验失败'
        this.setData({
          adminSubmitting: false,
          adminError: error.message === '管理员账号或密码错误' ? '管理员账号或密码错误' : error.message || ''
        })
        Toast({
          context: this,
          selector: '#management-toast',
          icon: 'error',
          message: toastMessage
        })
      })
  },

  onMenuItemTap(e: WechatMiniprogram.BaseEvent) {
    if (!this.data.isAdmin) {
      this.showAdminDialog()
      return
    }
    const dataset = e.currentTarget.dataset as { url?: string; text?: string; action?: string }
    if (dataset?.action === 'scan') {
      this.handleScanVerify()
      return
    }
    const url = dataset?.url
    if (!url) {
      wx.showToast({ title: `${dataset?.text || '功能'}敬请期待`, icon: 'none' })
      return
    }
    wx.navigateTo({ url })
  },

  handleScanVerify() {
    wx.scanCode({
      onlyFromCamera: true,
      scanType: ['qrCode'],
      success: async (res) => {
        let reservationId = ''
        try {
          const parsed = JSON.parse(res.result) as { reservationId?: string }
          reservationId = parsed.reservationId || ''
        } catch (error) {
          reservationId = res.result || ''
        }
        if (!reservationId) {
          Toast({ context: this, selector: '#management-toast', icon: 'error', message: '二维码无效' })
          return
        }
        try {
          wx.showLoading({ title: '核销中', mask: true })
          const updateRes = await wx.cloud.callFunction({
            name: 'reservation',
            data: {
              action: 'updateStatus',
              reservationId,
              status: 'verified'
            }
          })
          const updateResult = (updateRes.result || {}) as { success?: boolean; error?: string }
          wx.hideLoading()
          if (!updateResult?.success) {
            throw new Error(updateResult?.error || '核销失败')
          }
          Toast({ context: this, selector: '#management-toast', icon: 'success', message: '核销成功' })
        } catch (error) {
          wx.hideLoading()
          Toast({
            context: this,
            selector: '#management-toast',
            icon: 'error',
            message: (error as Error).message || '核销失败，请稍后再试'
          })
        }
      },
      fail: () => {
        Toast({ context: this, selector: '#management-toast', icon: 'error', message: '扫码取消或失败' })
      }
    })
  },

  noop() {}
})

export {}


