import { api } from './api'

export async function uploadVideo(
  file: Blob,
  fileName: string,
  onProgress?: (progress: number) => void
): Promise<string> {
  const formData = new FormData()
  formData.append('file', file, fileName)
  formData.append('type', 'video')

  const response = await api.post('/content/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    onUploadProgress: (progressEvent) => {
      if (onProgress && progressEvent.total) {
        const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total)
        onProgress(percentCompleted)
      }
    },
  })

  return response.data.storage_path
}

export async function uploadDocument(
  file: File,
  onProgress?: (progress: number) => void
): Promise<string> {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('type', 'document')

  const response = await api.post('/content/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    onUploadProgress: (progressEvent) => {
      if (onProgress && progressEvent.total) {
        const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total)
        onProgress(percentCompleted)
      }
    },
  })

  return response.data.storage_path
}

export async function getSignedUrl(path: string, expiresIn: number = 3600): Promise<string> {
  const response = await api.get(`/content/url?path=${encodeURIComponent(path)}`)
  return response.data.url
}
