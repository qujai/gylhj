import Toast from 'tdesign-miniprogram/toast/index'

function pad(n: number) {
  return n < 10 ? `0${n}` : `${n}`
}

function formatDate(time: number) {
  const date = new Date(time)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

Page({
  data: {
    loading: true,
    specialArticleId: '',
    specialArticleTitle: '',
    contributions: [] as any[],
    exporting: false,
    exportDialogVisible: false,
    exportDownloadURL: '',
    exportFileName: '',
    exportFileCount: 0,
    exportContributionCount: 0
  },

  onLoad(options: Record<string, string>) {
    const { specialArticleId, title } = options || {}
    if (!specialArticleId) {
      wx.showToast({ title: '缺少专稿ID', icon: 'none' })
      wx.navigateBack()
      return
    }
    this.setData({
      specialArticleId,
      specialArticleTitle: title ? decodeURIComponent(title) : '投稿记录'
    })
    wx.setNavigationBarTitle({ title: this.data.specialArticleTitle })
    this.fetchContributions()
  },

  async fetchContributions() {
    this.setData({ loading: true })
    try {
      const res = await wx.cloud.callFunction({
        name: 'contribution',
        data: {
          action: 'listBySpecial',
          specialArticleIds: [this.data.specialArticleId]
        }
      })
      if (!res.result?.success) {
        throw new Error(res.result?.error || '获取投稿记录失败')
      }
      const list = Array.isArray(res.result.data) ? res.result.data : []
      const contributions = list.map((item: any) => {
        // 处理文件列表，计算文件大小（MB）
        const files = Array.isArray(item.files) ? item.files.map((file: any) => ({
          ...file,
          sizeMB: file.size ? (file.size / 1024 / 1024).toFixed(2) : null
        })) : []
        return {
          ...item,
          files,
          createdAt: formatDate(item.createdAt || 0),
          statusText: this.getStatusText(item.status || 'pending')
        }
      })
      this.setData({ contributions, loading: false })
    } catch (error: any) {
      this.setData({ loading: false })
      Toast({
        context: this,
        selector: '#contributions-toast',
        icon: 'error',
        message: error?.message || '数据加载失败'
      })
    }
  },

  getStatusText(status: string) {
    switch (status) {
      case 'approved':
        return '已通过'
      case 'rejected':
        return '已驳回'
      case 'pending':
        return '已提交'
      default:
        return '待处理'
    }
  },

  async onDownloadFile(e: WechatMiniprogram.TouchEvent) {
    const dataset = e.currentTarget.dataset as { fileId?: string; fileName?: string; fileUrl?: string }
    const fileID = dataset?.fileId
    const fileName = dataset?.fileName || '文件'
    const fileUrl = dataset?.fileUrl

    if (!fileID && !fileUrl) {
      wx.showToast({ title: '文件信息缺失', icon: 'none' })
      return
    }

    wx.showLoading({ title: '下载中...', mask: true })

    try {
      let tempFilePath = ''

      // 如果是云存储文件ID，使用云下载
      if (fileID && fileID.startsWith('cloud://')) {
        try {
          // 尝试使用云存储下载
          const cloudRes = await wx.cloud.downloadFile({
            fileID: fileID
          })
          if (cloudRes.tempFilePath) {
            tempFilePath = cloudRes.tempFilePath
          } else {
            throw new Error('云存储下载失败，无临时文件路径')
          }
        } catch (cloudError: any) {
          console.warn('云存储下载失败，尝试获取临时链接', cloudError)
          // 如果云下载失败，尝试获取临时链接后下载
          const tempRes = await wx.cloud.getTempFileURL({
            fileList: [fileID]
          })
          const fileItem = tempRes.fileList?.find(item => item.fileID === fileID)
          if (fileItem?.tempFileURL) {
            const downloadRes = await new Promise<{ tempFilePath: string; statusCode?: number }>((resolve, reject) => {
              wx.downloadFile({
                url: fileItem.tempFileURL,
                success: (res) => {
                  if (res.tempFilePath) {
                    resolve(res)
                  } else {
                    reject(new Error('下载失败，无临时文件路径'))
                  }
                },
                fail: (err) => {
                  reject(err)
                }
              })
            })
            tempFilePath = downloadRes.tempFilePath
          } else {
            throw new Error('获取临时下载链接失败')
          }
        }
      } else if (fileID) {
        // 如果已经是临时链接或普通URL
        const downloadRes = await new Promise<{ tempFilePath: string; statusCode?: number }>((resolve, reject) => {
          wx.downloadFile({
            url: fileID,
            success: (res) => {
              if (res.tempFilePath) {
                resolve(res)
              } else {
                reject(new Error('下载失败，无临时文件路径'))
              }
            },
            fail: (err) => {
              reject(err)
            }
          })
        })
        tempFilePath = downloadRes.tempFilePath
      } else if (fileUrl) {
        // 使用 fileUrl 下载
        const downloadRes = await new Promise<{ tempFilePath: string; statusCode?: number }>((resolve, reject) => {
          wx.downloadFile({
            url: fileUrl,
            success: (res) => {
              if (res.tempFilePath) {
                resolve(res)
              } else {
                reject(new Error('下载失败，无临时文件路径'))
              }
            },
            fail: (err) => {
              reject(err)
            }
          })
        })
        tempFilePath = downloadRes.tempFilePath
      }

      if (!tempFilePath) {
        throw new Error('无法获取文件下载地址')
      }

      // 保存文件到本地
      wx.saveFile({
        tempFilePath: tempFilePath,
        success: (saveRes) => {
          wx.hideLoading()
          wx.showToast({
            title: '下载成功',
            icon: 'success'
          })
          
          // 获取文件扩展名判断文件类型
          const filePath = saveRes.savedFilePath
          const extMatch = fileName.match(/\.([^.]+)$/)
          const ext = extMatch ? extMatch[1].toLowerCase() : ''
          
          // 图片类型，使用预览图片
          const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp']
          if (imageExts.includes(ext)) {
            wx.previewImage({
              urls: [filePath],
              current: filePath,
              fail: (error) => {
                console.error('预览图片失败', error)
                wx.showToast({
                  title: '文件已保存到本地',
                  icon: 'success'
                })
              }
            })
            return
          }
          
          // 文档类型，尝试打开文档
          const documentExts = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt']
          if (documentExts.includes(ext)) {
            wx.openDocument({
              filePath: filePath,
              showMenu: true,
              success: () => {
                console.log('打开文件成功')
              },
              fail: (error) => {
                console.error('打开文件失败', error)
                // 如果打开失败，提示文件已保存
                wx.showToast({
                  title: '文件已保存，请在文件管理器中查看',
                  icon: 'none',
                  duration: 3000
                })
              }
            })
          } else {
            // 不支持的文件类型，提示已保存
            wx.showToast({
              title: '文件已保存到本地',
              icon: 'success',
              duration: 2000
            })
          }
        },
        fail: (error) => {
          wx.hideLoading()
          console.error('保存文件失败', error)
          wx.showToast({
            title: '保存文件失败',
            icon: 'none'
          })
        }
      })
    } catch (error: any) {
      wx.hideLoading()
      console.error('下载文件失败', error)
      const errorMsg = error?.message || error?.errMsg || '下载失败'
      wx.showToast({
        title: errorMsg,
        icon: 'none',
        duration: 3000
      })
    }
  },

  onContributionTap(e: WechatMiniprogram.TouchEvent) {
    const dataset = e.currentTarget.dataset as { id?: string }
    const id = dataset?.id
    if (!id) return
    wx.navigateTo({
      url: `/pages/contribution/records/detail/index?id=${id}`
    })
  },

  onPullDownRefresh() {
    this.fetchContributions().then(() => {
      wx.stopPullDownRefresh()
    })
  },

  async onExportAll() {
    if (this.data.contributions.length === 0) {
      Toast({
        context: this,
        selector: '#contributions-toast',
        icon: 'error',
        message: '没有可导出的投稿记录'
      })
      return
    }
    wx.showModal({
      title: '确认导出',
      content: `即将导出该专稿的所有投稿记录的附件文件，共 ${this.data.contributions.length} 条投稿记录。是否继续？`,
      success: (res) => {
        if (res.confirm) {
          this.doExport()
        }
      }
    })
  },

  async doExport() {
    this.setData({ exporting: true })
    try {
      const res = await wx.cloud.callFunction({
        name: 'contribution',
        data: {
          action: 'exportBySpecial',
          specialArticleId: this.data.specialArticleId
        }
      })
      if (!res.result?.success) {
        throw new Error(res.result?.error || '导出失败')
      }
      const { downloadURL, fileName, fileCount, contributionCount } = res.result.data || {}
      if (!downloadURL) {
        throw new Error('生成下载链接失败')
      }
      this.setData({
        exportDialogVisible: true,
        exportDownloadURL: downloadURL,
        exportFileName: fileName || 'contributions_export.zip',
        exportFileCount: fileCount || 0,
        exportContributionCount: contributionCount || 0,
        exporting: false
      })
    } catch (error: any) {
      this.setData({ exporting: false })
      Toast({
        context: this,
        selector: '#contributions-toast',
        icon: 'error',
        message: error?.message || '导出失败，请稍后重试'
      })
    }
  },

  onExportDialogClose() {
    this.setData({ exportDialogVisible: false })
  },

  onCopyDownloadLink() {
    const url = this.data.exportDownloadURL
    if (!url) {
      Toast({
        context: this,
        selector: '#contributions-toast',
        icon: 'error',
        message: '下载链接为空'
      })
      return
    }
    wx.setClipboardData({
      data: url,
      success: () => {
        Toast({
          context: this,
          selector: '#contributions-toast',
          message: '下载链接已复制到剪贴板'
        })
      },
      fail: () => {
        Toast({
          context: this,
          selector: '#contributions-toast',
          icon: 'error',
          message: '复制失败'
        })
      }
    })
  }
})

export {}

