Page({
  data: {
    menuItems: [
      { text: '日常投稿', icon: 'calendar', url: '/pages/contribution/index' },
      { text: '活动专稿', icon: 'edit-1' },
      { text: '云奖库', icon: 'gift', url: '/pages/contribution/rewards/index' },
      { text: '云反馈', icon: 'help-circle', url: '/pages/contribution/feedback/index' }
    ],
    needPlaceholder: false
  },

  onLoad() {
    this.updatePlaceholder()
  },

  updatePlaceholder() {
    const count = this.data.menuItems.length
    const needPlaceholder = count % 2 !== 0
    if (needPlaceholder !== this.data.needPlaceholder) {
      this.setData({ needPlaceholder })
    }
  },

  onMenuItemTap(e) {
    const { url, text } = e.currentTarget.dataset
    if (!url) {
      if (text === '活动专稿') {
        wx.showToast({
          title: '请在首页的活动专稿卡片中点击预约',
          icon: 'none',
          duration: 2500
        })
      }
      return
    }
    wx.navigateTo({ url })
  },

  onRecordTap() {
    wx.navigateTo({ url: '/pages/contribution/records/index' })
  }
})

