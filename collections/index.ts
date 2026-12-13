import { multiTenantPlugin } from '@payloadcms/plugin-multi-tenant';
import type { CollectionConfig, Config } from 'payload';
import { Users } from './Users';
import { Tenants } from './Tenants';
import { Sites } from './Sites';
import { Leads } from './Leads';
import { LeadEvents } from './LeadEvents';
import { AuditLogs } from './AuditLogs';
// M11-M13
import { Tools } from './Tools';
import { ToolUsage } from './ToolUsage';
import { GBPConnections } from './GBPConnections';
import { ReviewRequests } from './ReviewRequests';
// M19 — public-facing content collections
import { Posts } from './Posts';
import { Services } from './Services';
import { Testimonials } from './Testimonials';
// M20 — two-way SMS + calendar bookings
import { Messages } from './Messages';
import { Appointments } from './Appointments';

export const collections: CollectionConfig[] = [
  Users,
  Tenants,
  Sites,
  Leads,
  LeadEvents,
  AuditLogs,
  // M11 — global tool registry (not tenant-scoped)
  Tools,
  // M11-M13 — tenant-scoped (multi-tenant plugin adds tenant field)
  ToolUsage,
  GBPConnections,
  ReviewRequests,
  // M19 — public-facing content (tenant-scoped, public read)
  Posts,
  Services,
  Testimonials,
  // M20 — two-way SMS threads + calendar bookings (tenant-scoped)
  Messages,
  Appointments,
];

/**
 * Multi-tenant plugin wiring.
 *
 * - `collections`: tenant-owned collections that get a `tenant` relationship
 *   field (Sites, Leads, LeadEvents, AuditLogs). `tenants` (the tenant root)
 *   and `users` (gets a `tenants` array instead) are excluded.
 * - `userHasAccessToAllTenants`: `agency-owner` role bypasses tenant scoping.
 *
 * Explicit role + tenant access is ALSO defined in `access.ts` and attached to
 * each collection, so isolation never depends solely on this plugin.
 */

const ASSIGN_TENANT_TRIGGER =
  '@payloadcms/plugin-multi-tenant/client#AssignTenantFieldTrigger';

/**
 * Cosmetic-only: removes the plugin's "Assign Tenant" edit-menu trigger from
 * every tenant-enabled collection's admin 3-dot menu. The tenant field stays
 * read-only (plugin `allowEdit: false`) and the M3.2 `beforeChange` hook still
 * enforces immutability — this only removes the UI affordance, nothing else.
 */
const removeAssignTenantTrigger = (config: Config): Config => {
  config.collections?.forEach((collection) => {
    const edit = collection.admin?.components?.edit;
    if (edit?.editMenuItems) {
      edit.editMenuItems = edit.editMenuItems.filter(
        (item) => (item as { path?: string } | null)?.path !== ASSIGN_TENANT_TRIGGER,
      );
    }
  });
  return config;
};

export const plugins = [
  multiTenantPlugin({
    collections: {
      sites: {},
      leads: {},
      'lead-events': {},
      'audit-logs': {},
      // M11-M13 — tenant-scoped via plugin
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...({ 'tool-usage': {}, 'gbp-connections': {}, 'review-requests': {},
            'posts': {}, 'services': {}, 'testimonials': {},
            'messages': {}, 'appointments': {} } as any),
    },
    userHasAccessToAllTenants: (user) =>
      (user as { role?: string } | null)?.role === 'agency-owner',
  }),
  // Runs AFTER the multi-tenant plugin, stripping the "Assign Tenant" trigger
  // the plugin injects into each collection's edit menu.
  removeAssignTenantTrigger,
];
