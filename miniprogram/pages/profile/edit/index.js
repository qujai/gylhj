Page({
  data: {
    avatarPreview: '',
    avatarFileID: '',
    name: '',
    phone: '',
    createdAt: 0,
    recordId: '',
    uploading: false,
    saving: false
  },

  onLoad() {
    this.loadUserProfile()
  },

  async loadUserProfile() {
    if (!wx.cloud) {
      wx.showToast({ title: '请启用云开发', icon: 'none' })
      return
    }
    const openid = wx.getStorageSync('openid')
    if (!openid) return
    try {
      const db = wx.cloud.database()
      const res = await db.collection('users').where({ openid }).get()
      const record = Array.isArray(res.data) ? res.data[0] : res.data
      if (record) {
        const avatar = record.avatar || record.avatarUrl || ''
        const setState = (url) => {
          this.setData({
            avatarPreview: url || '',
            avatarFileID: avatar || '',
            name: record.nickname || '',
            phone: record.phone || '',
            createdAt: record.createdAt || 0,
            recordId: record._id ? String(record._id) : ''
          })
        }
        if (avatar && avatar.startsWith('cloud://') && wx.cloud?.getTempFileURL) {
          wx.cloud
            .getTempFileURL({
              fileList: [avatar]
            })
            .then((res2) => {
              const temp = res2.fileList?.[0]?.tempFileURL || avatar
              setState(temp)
            })
            .catch(() => setState(avatar))
        } else {
          setState(avatar)
        }
      }
    } catch (error) {
      console.warn('loadUserProfile failed', error)
    }
  },

  onNameInput(e) {
    this.setData({ name: e.detail.value })
  },

  onPhoneInput(e) {
    this.setData({ phone: e.detail.value })
  },

  onChooseAvatar() {
    wx.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const filePath = res.tempFilePaths && res.tempFilePaths[0]
        if (!filePath) return
        this.uploadAvatar(filePath)
        this.setData({ avatarPreview: filePath })
      }
    })
  },

  async uploadAvatar(filePath) {
    if (!wx.cloud) {
      wx.showToast({ title: '请启用云开发', icon: 'none' })
      return
    }
    const openid = wx.getStorageSync('openid')
    if (!openid) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }
    this.setData({ uploading: true })
    try {
      const ext = filePath.substring(filePath.lastIndexOf('.')) || '.png'
      const cloudPath = `avatars/${openid}-${Date.now()}${ext}`
      const uploadRes = await wx.cloud.uploadFile({
        cloudPath,
        filePath
      })
      const fileID = uploadRes.fileID
      this.setData({
        avatarFileID: fileID,
        avatarPreview: fileID
      })
      wx.showToast({ title: '头像已上传', icon: 'success' })
    } catch (error) {
      console.warn('upload avatar failed', error)
      wx.showToast({ title: '上传失败，请稍后重试', icon: 'none' })
    } finally {
      this.setData({ uploading: false })
    }
  },

  async onSubmit() {
    if (this.data.saving) return
    const name = (this.data.name || '').trim()
    const phone = (this.data.phone || '').trim()
    if (!name) {
      wx.showToast({ title: '请输入姓名', icon: 'none' })
      return
    }
    if (!/^1\d{10}$/.test(phone)) {
      wx.showToast({ title: '请输入有效手机号', icon: 'none' })
      return
    }
    const openid = wx.getStorageSync('openid')
    if (!openid) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }
    this.setData({ saving: true })
    try {
      const avatarFinal = this.data.avatarFileID || this.data.avatarPreview || ''
      const res = await wx.cloud.callFunction({
        name: 'updateUserProfile',
        data: {
          openid,
          payload: {
            nickname: name,
            avatar: avatarFinal,
            phone
          }
        }
      })

      if (!res.result?.success) {
        throw new Error(res.result?.error || '更新失败')
      }

      const latest = res.result.data || {}
      const storedAvatar = latest.avatar || avatarFinal
      const avatarDisplay = storedAvatar && storedAvatar.startsWith('cloud://') ? await this.getTempUrl(storedAvatar) : storedAvatar

      wx.setStorageSync('userProfile', {
        nickname: latest.nickname || name,
        avatar: avatarDisplay || storedAvatar,
        avatarFileID: storedAvatar
      })
      wx.setStorageSync('openid', openid)
      wx.showToast({ title: '保存成功', icon: 'success' })
      setTimeout(() => {
        wx.navigateBack({ delta: 1 })
      }, 600)
    } catch (error) {
      console.warn('save profile failed', error)
      wx.showToast({ title: error.message || '保存失败，请稍后再试', icon: 'none' })
    } finally {
      this.setData({ saving: false })
    }
  },

  async getTempUrl(fileID) {
    try {
      if (!fileID || !fileID.startsWith('cloud://') || !wx.cloud?.getTempFileURL) return fileID
      const res = await wx.cloud.getTempFileURL({ fileList: [fileID] })
      return res.fileList?.[0]?.tempFileURL || fileID
    } catch (error) {
      console.warn('getTempUrl failed', error)
      return fileID
    }
  }
})


