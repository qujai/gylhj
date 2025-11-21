import './utils/share'

// app.ts
App<IAppOption>({
  globalData: {},
  onLaunch() {
    if (!wx.cloud) {
      console.error('基础库版本过低，无法使用云开发能力')
    } else {
      wx.cloud.init({
        env: 'cloud1-5gc7gk7ydbf26-4bz9ba7e871',
        traceUser: true
      })
    }
  },
})