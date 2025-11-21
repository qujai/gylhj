function formatDate(time) {
  if (typeof time === 'number') {
    const date = new Date(time)
    return `${date.getFullYear()}-${(`${date.getMonth() + 1}`).padStart(2, '0')}-${(`${date.getDate()}`).padStart(2, '0')}`
  }
  if (time && typeof time.toDate === 'function') {
    const date = time.toDate()
    return `${date.getFullYear()}-${(`${date.getMonth() + 1}`).padStart(2, '0')}-${(`${date.getDate()}`).padStart(2, '0')}`
  }
  return ''
}

Page({
  data: {
    loading: true,
    record: {
      name: '',
      content: '',
      createdAt: ''
    }
  },

  onLoad(options) {
    const id = options?.id
    if (!id) {
      wx.showToast({ title: '缺少记录ID', icon: 'none' })
      this.setData({ loading: false })
      return
    }
    this.fetchDetail(id)
  },

  fetchDetail(id) {
    wx.cloud
      .callFunction({
        name: 'feedback',
        data: { action: 'detail', id }
      })
      .then((res) => {
        if (!res.result?.success || !res.result?.data) {
          throw new Error(res.result?.error || '反馈不存在')
        }
        const data = res.result.data
        this.setData({
          record: {
            id: data._id || id,
            name: data.name || '匿名用户',
            content: data.content || '',
            createdAt: formatDate(data.createdAt)
          },
          loading: false
        })
      })
      .catch((error) => {
        console.error('fetch feedback detail failed', error)
        wx.showToast({ title: error.message || '加载失败', icon: 'none' })
        this.setData({ loading: false })
      })
  }
})

