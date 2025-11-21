type RecordItem = {
  id: string
  title: string
  description: string
  createdAt: string
  status: string
}

Page({
  data: {
    activeTab: 'daily',
    dailyLoading: false,
    dailyRecords: [] as RecordItem[],
    specialLoading: false,
    specialRecords: [] as RecordItem[]
  },

  onShow() {
    this.loadDailyRecords()
    if (this.data.activeTab === 'special') {
      this.loadSpecialRecords()
    }
  },

  onChange(e: WechatMiniprogram.BaseEvent) {
    const { value } = e.detail as { value: string }
    this.setData({ activeTab: value })
    if (value === 'special') {
      this.loadSpecialRecords()
    }
  },

  loadDailyRecords() {
    if (this.data.dailyLoading) return
    this.setData({ dailyLoading: true })
    wx.cloud
      .callFunction({
        name: 'contribution',
        data: { action: 'list', type: 'daily' }
      })
      .then((res) => {
        const list = Array.isArray(res.result?.data) ? res.result.data : []
        const mapped: RecordItem[] = list.map((item: any) => ({
          id: item._id || item.id || '',
          title: item.title || '未命名投稿',
          description: item.description || '',
          createdAt: this.formatDate(item.createdAt),
          status: item.status || 'pending'
        }))
        this.setData({ dailyRecords: mapped })
      })
      .catch((error: Error) => {
        console.error('load daily records failed', error)
        wx.showToast({ title: error.message || '记录加载失败', icon: 'none' })
      })
      .finally(() => {
        this.setData({ dailyLoading: false })
      })
  },

  formatDate(time: any) {
    if (typeof time === 'number') {
      const date = new Date(time)
      return `${date.getFullYear()}-${(`${date.getMonth() + 1}`).padStart(2, '0')}-${(`${date.getDate()}`).padStart(2, '0')}`
    }
    if (time && time.toDate) {
      const date = time.toDate()
      return `${date.getFullYear()}-${(`${date.getMonth() + 1}`).padStart(2, '0')}-${(`${date.getDate()}`).padStart(2, '0')}`
    }
    return ''
  },

  onRecordTap(e: WechatMiniprogram.BaseEvent) {
    const { id } = e.currentTarget.dataset as { id?: string }
    if (!id) return
    wx.navigateTo({ url: `/pages/contribution/records/detail/index?id=${id}` })
  },

  async loadSpecialRecords() {
    if (this.data.specialLoading) return
    this.setData({ specialLoading: true })
    try {
      // 获取用户的专稿投稿记录
      const res = await wx.cloud.callFunction({
        name: 'contribution',
        data: { action: 'list', type: 'special' }
      })
      const list = Array.isArray(res.result?.data) ? res.result.data : []
      
      // 获取所有相关的专稿信息
      const specialArticleIds = Array.from(new Set(
        list
          .map((item: any) => item.specialArticleId)
          .filter((id: string) => id)
      ))
      
      let articleMap: Record<string, any> = {}
      if (specialArticleIds.length > 0) {
        // 批量获取专稿信息（微信云数据库不支持批量ID查询，需要逐个获取）
        // 但可以使用 Promise.all 并行获取以提高效率
        const articlePromises = specialArticleIds.map(async (id) => {
          try {
            const articleRes = await wx.cloud.callFunction({
              name: 'specialArticle',
              data: { action: 'detail', id }
            })
            if (articleRes.result?.success && articleRes.result?.data) {
              return { id, data: articleRes.result.data }
            }
            return null
          } catch (error) {
            console.warn('load special article failed', id, error)
            return null
          }
        })
        const articleResults = await Promise.all(articlePromises)
        articleResults.forEach((result) => {
          if (result) {
            articleMap[result.id] = result.data
          }
        })
      }
      
      const mapped: RecordItem[] = list.map((item: any) => {
        const article = articleMap[item.specialArticleId || '']
        const articleTitle = article?.title || '未知专稿'
        return {
          id: item._id || item.id || '',
          title: `${articleTitle} - ${item.title || '未命名投稿'}`,
          description: item.description || '',
          createdAt: this.formatDate(item.createdAt),
          status: item.status || 'pending',
          articleTitle: articleTitle
        }
      })
      this.setData({ specialRecords: mapped })
    } catch (error: any) {
      console.error('load special records failed', error)
      wx.showToast({ title: error.message || '记录加载失败', icon: 'none' })
    } finally {
      this.setData({ specialLoading: false })
    }
  },

  onPullDownRefresh() {
    if (this.data.activeTab === 'daily') {
      this.loadDailyRecords()
    } else {
      this.loadSpecialRecords()
    }
    setTimeout(() => {
      wx.stopPullDownRefresh()
    }, 500)
  }
})

export {}


