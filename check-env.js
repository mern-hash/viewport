#!/usr/bin/env node

/**
 * Environment Variables Checker
 * Verifies that all required environment variables are set
 */

import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const requiredFrontendVars = [
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'VITE_API_URL'
];

const optionalFrontendVars = [
  'VITE_APP_NAME',
  'VITE_ENV',
  'VITE_DEBUG',
  'VITE_TOKEN_KEY',
  'VITE_USER_KEY',
  'VITE_PDF_WORKER_CDN',
  'VITE_STORAGE_BUCKET_NAME',
  'VITE_WS_URL',
  'VITE_DEBUG_ENDPOINT'
];

const requiredBackendVars = [
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'DATABASE_URL',
  'PORT',
  'FRONTEND_URL'
];

const optionalBackendVars = [
  'NODE_ENV',
  'API_URL',
  'STORAGE_BUCKET_NAME',
  'STORAGE_SIGNED_URL_EXPIRES_IN',
  'AUTH_TOKEN_PREFIX',
  'JWT_SECRET',
  'JWT_EXPIRES_IN',
  'DB_POOL_MAX',
  'DB_POOL_IDLE_TIMEOUT',
  'DB_POOL_CONNECTION_TIMEOUT',
  'MAX_FILE_SIZE',
  'ALLOWED_FILE_TYPES',
  'UPLOAD_DIR',
  'WS_CORS_ORIGINS',
  'RATE_LIMIT_ENABLED',
  'LOG_LEVEL',
  'DEBUG',
  'DEBUG_ENDPOINT'
];

function checkEnvFile(filePath, requiredVars, optionalVars, name) {
  console.log(`\n🔍 Checking ${name}...`);
  
  if (!existsSync(filePath)) {
    console.log(`❌ ${filePath} does not exist`);
    console.log(`   Create it from ${filePath}.example`);
    return false;
  }

  const content = readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  const envVars = {};
  
  lines.forEach(line => {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#')) {
      const [key, ...valueParts] = trimmed.split('=');
      if (key) {
        envVars[key.trim()] = valueParts.join('=').trim();
      }
    }
  });

  let allPresent = true;
  
  // Check required variables
  requiredVars.forEach(varName => {
    const value = envVars[varName];
    if (!value || value === '') {
      console.log(`❌ ${varName} is missing or empty (REQUIRED)`);
      allPresent = false;
    } else {
      // Mask sensitive values
      const maskedValue = varName.includes('KEY') || varName.includes('SECRET') || varName.includes('PASSWORD') || varName.includes('TOKEN')
        ? value.substring(0, 8) + '...' + value.substring(value.length - 4)
        : value;
      console.log(`✅ ${varName} is set: ${maskedValue}`);
    }
  });

  // Check optional variables
  if (optionalVars && optionalVars.length > 0) {
    console.log(`\n   Optional variables:`);
    optionalVars.forEach(varName => {
      const value = envVars[varName];
      if (value && value !== '') {
        const maskedValue = varName.includes('KEY') || varName.includes('SECRET') || varName.includes('PASSWORD') || varName.includes('TOKEN')
          ? value.substring(0, 8) + '...' + value.substring(value.length - 4)
          : value;
        console.log(`   ✅ ${varName}: ${maskedValue}`);
      } else {
        console.log(`   ⚪ ${varName}: not set (using default)`);
      }
    });
  }

  return allPresent;
}

console.log('🔐 Environment Variables Checker\n');
console.log('='.repeat(50));

const frontendPath = join(__dirname, 'frontend', '.env');
const backendPath = join(__dirname, 'backend', '.env');

const frontendOk = checkEnvFile(frontendPath, requiredFrontendVars, optionalFrontendVars, 'Frontend');
const backendOk = checkEnvFile(backendPath, requiredBackendVars, optionalBackendVars, 'Backend');

console.log('\n' + '='.repeat(50));

if (frontendOk && backendOk) {
  console.log('\n✅ All environment variables are configured!');
  process.exit(0);
} else {
  console.log('\n❌ Some environment variables are missing.');
  console.log('\n📝 Next steps:');
  console.log('1. Copy .env.example files to .env in both frontend and backend');
  console.log('2. Fill in your Supabase credentials');
  console.log('3. Run this checker again: node check-env.js');
  process.exit(1);
}
