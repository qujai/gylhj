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
    records: []
  },

  onShow() {
    this.loadRecords()
  },

  loadRecords() {
    this.setData({ loading: true })
    wx.cloud
      .callFunction({
        name: 'feedback',
        data: { action: 'list' }
      })
      .then((res) => {
        if (!res.result?.success) {
          throw new Error(res.result?.error || '查询失败')
        }
        const list = Array.isArray(res.result?.data) ? res.result.data : []
        const records = list.map((item) => ({
          id: item._id || item.id || '',
          name: item.name || '匿名用户',
          content: item.content || '',
          createdAt: formatDate(item.createdAt)
        }))
        this.setData({ records })
      })
      .catch((error) => {
        console.error('load feedback records failed', error)
        wx.showToast({ title: error.message || '记录加载失败', icon: 'none' })
        this.setData({ records: [] })
      })
      .finally(() => {
        this.setData({ loading: false })
      })
  },

  onRecordTap(e) {
    const { id } = e.currentTarget.dataset || {}
    if (!id) return
    wx.navigateTo({ url: `/pages/management/feedback/detail/index?id=${id}` })
  },

  onPullDownRefresh() {
    this.loadRecords()
    setTimeout(() => {
      wx.stopPullDownRefresh()
    }, 500)
  }
})

