#!/usr/bin/env node

/**
 * Supabase Setup Verification Script
 * Checks if Supabase is properly configured and accessible
 */

import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { createClient } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🔍 Verifying Supabase Setup...\n');
console.log('='.repeat(50));

// Read environment variables
function loadEnv(filePath) {
  if (!existsSync(filePath)) {
    return null;
  }
  
  const content = readFileSync(filePath, 'utf-8');
  const env = {};
  
  content.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#')) {
      const [key, ...valueParts] = trimmed.split('=');
      if (key) {
        env[key.trim()] = valueParts.join('=').trim();
      }
    }
  });
  
  return env;
}

const frontendEnv = loadEnv(join(__dirname, 'frontend', '.env'));
const backendEnv = loadEnv(join(__dirname, 'backend', '.env'));

if (!frontendEnv || !backendEnv) {
  console.log('❌ .env files not found. Run: ./create-env-files.sh');
  process.exit(1);
}

const supabaseUrl = frontendEnv.VITE_SUPABASE_URL || backendEnv.SUPABASE_URL;
const supabaseAnonKey = frontendEnv.VITE_SUPABASE_ANON_KEY;
const supabaseServiceKey = backendEnv.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
  console.log('❌ Missing Supabase credentials in .env files');
  console.log('   Please complete the Supabase setup guide: supabase-setup-guide.md');
  process.exit(1);
}

console.log('✅ Environment variables found\n');

// Test connection with anon key
console.log('🔌 Testing Supabase connection...');
try {
  const supabase = createClient(supabaseUrl, supabaseAnonKey);
  
  // Test database connection
  const { data: tables, error: tablesError } = await supabase
    .from('content')
    .select('id')
    .limit(1);
  
  if (tablesError) {
    if (tablesError.message.includes('relation') || tablesError.message.includes('does not exist')) {
      console.log('❌ Database tables not found');
      console.log('   → Run the migration SQL in Supabase SQL Editor');
      console.log('   → File: supabase/migrations/001_initial_schema.sql');
      process.exit(1);
    } else {
      console.log('⚠️  Database connection issue:', tablesError.message);
    }
  } else {
    console.log('✅ Database connection successful');
    console.log('✅ Tables exist');
  }
  
  // Test storage bucket
  const { data: buckets, error: bucketsError } = await supabase.storage.listBuckets();
  
  if (bucketsError) {
    console.log('⚠️  Storage access issue:', bucketsError.message);
  } else {
    const contentBucket = buckets?.find(b => b.name === 'content');
    if (contentBucket) {
      console.log('✅ Storage bucket "content" exists');
      if (contentBucket.public) {
        console.log('⚠️  Warning: Bucket is public (should be private)');
      } else {
        console.log('✅ Bucket is private (correct)');
      }
    } else {
      console.log('❌ Storage bucket "content" not found');
      console.log('   → Create it in Supabase Dashboard → Storage');
      console.log('   → Name: content, Private: true');
      process.exit(1);
    }
  }
  
  // Test service role key
  console.log('\n🔐 Testing service role key...');
  const adminSupabase = createClient(supabaseUrl, supabaseServiceKey);
  const { error: adminError } = await adminSupabase.auth.admin.listUsers();
  
  if (adminError) {
    console.log('❌ Service role key invalid:', adminError.message);
    console.log('   → Check backend/.env SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  } else {
    console.log('✅ Service role key is valid');
  }
  
} catch (error) {
  console.log('❌ Connection failed:', error.message);
  console.log('   → Check your Supabase URL and keys');
  process.exit(1);
}

console.log('\n' + '='.repeat(50));
console.log('\n✅ Supabase setup verified successfully!');
console.log('\n🚀 You can now start the application:');
console.log('   Terminal 1: npm run dev:backend');
console.log('   Terminal 2: npm run dev:frontend');
console.log('   Then visit: http://localhost:3000\n');
