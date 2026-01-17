# Multi-Tenant Architecture with Row Level Security (RLS)

This document describes the multi-tenant architecture and RLS implementation for ViewPulse.

## Overview

ViewPulse now supports multi-tenancy with complete data isolation using PostgreSQL Row Level Security (RLS). Each tenant (organization) has its own isolated data space.

## Architecture

### Database Schema

1. **Tenants Table**: Stores organization/tenant information
   - `id`: UUID primary key
   - `name`: Tenant name
   - `slug`: Unique identifier for tenant
   - `created_at`, `updated_at`: Timestamps

2. **Tenant Isolation**: All user-facing tables include `tenant_id`:
   - `auth.users`: Users belong to a tenant
   - `content`: Content is scoped to a tenant
   - Related tables inherit tenant context through content

### Row Level Security (RLS)

RLS policies enforce tenant isolation at the database level:

1. **Tenant Isolation Policies**: Ensure users can only access data from their tenant
2. **User Access Policies**: Allow users to manage their own content
3. **Public Content Policies**: Allow viewing public/unlisted content within tenant

### Key Functions

- `current_tenant_id()`: Returns the current tenant ID from session
- `current_user_id()`: Returns the current user ID from session
- `set_tenant_context(tenant_id, user_id)`: Sets the tenant and user context for RLS

## Implementation Details

### Authentication Flow

1. User signs up → Tenant is created (or assigned to existing)
2. User signs in → Tenant context is set via `set_tenant_context()`
3. All subsequent queries are automatically filtered by tenant via RLS

### Backend Changes

1. **Auth Middleware**: Sets tenant context after authentication
2. **Services**: All queries respect tenant boundaries
3. **Routes**: Protected routes require authentication (which sets tenant context)

### Frontend Changes

- User context includes `tenant_id`
- API calls automatically include tenant context via auth token

## Migration

Run the migration to add multi-tenant support:

```bash
psql -U postgres -d postgres -f supabase/migrations/003_multi_tenant_rls.sql
```

## Testing

All tests verify tenant isolation:
- Users from different tenants cannot access each other's data
- Content is properly scoped to tenants
- RLS policies are enforced

## Security Considerations

1. **Tenant Isolation**: RLS ensures data cannot leak between tenants
2. **Context Setting**: Tenant context is set per-request, preventing cross-tenant access
3. **Public Content**: Public content is still tenant-scoped for security

## Future Enhancements

- Subdomain-based tenant routing
- Tenant-specific customizations
- Cross-tenant collaboration (if needed)
