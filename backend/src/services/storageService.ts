import { supabase } from './supabase.js'

const STORAGE_BUCKET = process.env.STORAGE_BUCKET_NAME || 'content'
const DEFAULT_EXPIRES_IN = parseInt(process.env.STORAGE_SIGNED_URL_EXPIRES_IN || '3600', 10)

export const storageService = {
  async getSignedUrl(path: string, expiresIn: number = DEFAULT_EXPIRES_IN): Promise<string> {
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(path, expiresIn)

    if (error) {
      throw new Error(`Failed to create signed URL: ${error.message}`)
    }

    return data.signedUrl
  },

  async deleteFile(path: string): Promise<void> {
    const { error } = await supabase.storage.from(STORAGE_BUCKET).remove([path])

    if (error) {
      throw new Error(`Failed to delete file: ${error.message}`)
    }
  },
}
