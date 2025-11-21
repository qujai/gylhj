Page({
  data: {
    form: {
      name: '',
      content: ''
    },
    submitting: false
  },

  onNameChange(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ 'form.name': e.detail.value })
  },

  onContentChange(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ 'form.content': e.detail.value })
  },

  onSubmit() {
    const { name, content } = this.data.form
    if (!name.trim()) {
      wx.showToast({ title: '请填写姓名', icon: 'none' })
      return
    }
    if (!content.trim()) {
      wx.showToast({ title: '请填写反馈内容', icon: 'none' })
      return
    }
    this.setData({ submitting: true })
    wx.cloud
      .callFunction({
        name: 'feedback',
        data: {
          action: 'submit',
          payload: {
            name: name.trim(),
            content: content.trim()
          }
        }
      })
      .then((res) => {
        if (!res.result?.success) {
          throw new Error(res.result?.error || '提交失败')
        }
        wx.showToast({ title: '已提交反馈', icon: 'success' })
        this.setData({
          form: { name: '', content: '' }
        })
      })
      .catch((error: Error) => {
        const message =
          error.message === 'Cloud API error: code InvalidFunctionName'
            ? '反馈云函数不存在，请先在云开发控制台创建并部署 feedback 函数'
            : error.message || '提交失败，请稍后重试'
        console.error('submit feedback failed', error)
        wx.showToast({ title: message, icon: 'none', duration: 3000 })
      })
      .finally(() => {
        this.setData({ submitting: false })
      })
  }
})

export {}


