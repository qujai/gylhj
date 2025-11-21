interface PublishItem {
  text: string
  icon: string
  url?: string
}

Page({
  data: {
    publishItems: [
      { text: '发布活动', icon: 'notification' },
      { text: '发布投稿', icon: 'edit-1', url: '/pages/publish/special/index' },
      { text: '发布预约', icon: 'calendar-1', url: '/pages/publisher/index' }
    ] as PublishItem[]
  },

  onPublishItemTap(e: WechatMiniprogram.BaseEvent) {
    const dataset = e.currentTarget.dataset as { url?: string; text?: string }
    const url = dataset?.url
    const text = dataset?.text

    if (!url) {
      wx.showToast({
        title: `${text || '功能'}敬请期待`,
        icon: 'none'
      })
      return
    }
    wx.navigateTo({ url })
  }
})

export {}

