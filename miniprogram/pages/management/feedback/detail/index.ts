type FeedbackDetail = {
  id: string
  name: string
  content: string
  createdAt: string
}

function formatDate(time: any) {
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
      id: '',
      name: '',
      content: '',
      createdAt: ''
    } as FeedbackDetail
  },

  onLoad(options: Record<string, string | undefined>) {
    const id = options?.id
    if (!id) {
      wx.showToast({ title: '缺少反馈ID', icon: 'none' })
      this.setData({ loading: false })
      return
    }
    this.fetchDetail(id)
  },

  fetchDetail(id: string) {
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
        const record: FeedbackDetail = {
          id: data._id || id,
          name: data.name || '匿名用户',
          content: data.content || '',
          createdAt: formatDate(data.createdAt)
        }
        this.setData({ record, loading: false })
      })
      .catch((error: Error) => {
        console.error('fetch feedback detail failed', error)
        wx.showToast({ title: error.message || '加载失败', icon: 'none' })
        this.setData({ loading: false })
      })
  }
})

export {}

