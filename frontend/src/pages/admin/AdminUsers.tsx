import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ExpandableSearch } from '../../components/ui/ExpandableSearch';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Dialog } from '../../components/ui/Dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/Table';
import { Loading } from '../../components/ui/Loading';
import { ApiError, api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { AdminUser, AdminUserList } from '../../types/admin';

const PAGE_SIZE = 20;

export const AdminUsers = () => {
  const [items, setItems] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState('');
  const [appliedQ, setAppliedQ] = useState('');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [pendingUser, setPendingUser] = useState<AdminUser | null>(null);

  const fetchUsers = (query = '', off = 0): Promise<AdminUserList> => {
    const params = new URLSearchParams();
    if (query?.trim()) params.set('q', query.trim());
    params.set('limit', String(PAGE_SIZE));
    params.set('offset', String(off));
    return api.get<AdminUserList>(`/api/v1/admin/users?${params}`);
  };

  const load = useCallback(async (query = '', off = 0) => {
    try {
      const data = await fetchUsers(query, off);
      setItems(data.items);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api.get<AdminUserList>(`/api/v1/admin/users?limit=${PAGE_SIZE}&offset=0`)
      .then((data) => {
        if (!active) return;
        setItems(data.items);
        setTotal(data.total);
        setError('');
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load users.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const search = () => {
    setOffset(0);
    setAppliedQ(q);
    setLoading(true); setError('');
    void load(q, 0);
  };


  const toggle = async (user: AdminUser) => {
    setBusyId(user.id);
    setError('');
    setAnnouncement('');
    try {
      const updated = await api.patch<AdminUser>(`/api/v1/admin/users/${user.id}`, { is_active: !user.is_active });
      setItems((cur) => cur.map((u) => (u.id === updated.id ? updated : u)));
      setAnnouncement(`${updated.full_name || updated.email} is now ${updated.is_active ? 'active' : 'disabled'}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update user.');
    } finally {
      setBusyId(null);
      setPendingUser(null);
    }
  };

  const page = Math.floor(offset / PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="User management"
        description="View accounts and manage access. Sensitive credentials are never shown."
      />

      <Card className="mb-4 p-5">
        <p role="status" aria-live="polite" className="sr-only">{announcement}</p>
        <form className="flex flex-wrap gap-3 items-end" onSubmit={(e) => { e.preventDefault(); search(); }}>
          <div className="min-w-0 flex-1">
            <p className="block text-sm font-medium text-ink-muted mb-1.5">Search</p>
            <ExpandableSearch
              label="Search users"
              name="user_search"
              value={q}
              onChange={setQ}
              onClear={() => setQ('')}
              placeholder="Search by name or email"
              defaultOpen
            />
          </div>
          <Button type="submit" variant="secondary" size="sm" className="mb-0.5">Search</Button>
        </form>
      </Card>

      {error && (
        <div className="mb-4 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm" role="alert">{error}</div>
      )}

      {loading ? <Loading>Loading users…</Loading> : items.length === 0 ? (
        <Card><EmptyState title="No users found" description="Try adjusting your search." /></Card>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="w-32">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="text-ink font-medium">{u.full_name}</TableCell>
                  <TableCell className="text-muted">{u.email}</TableCell>
                  <TableCell>{u.role}</TableCell>
                  <TableCell>
                    {u.is_active ? (
                      <Badge variant="matched">Active</Badge>
                    ) : (
                      <Badge variant="missing">Disabled</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-muted whitespace-nowrap">{formatDateTime(u.created_at)}</TableCell>
                  <TableCell>
                    <Button
                      variant={u.is_active ? 'danger' : 'secondary'}
                      size="sm"
                      disabled={busyId === u.id}
                      loading={busyId === u.id}
                      onClick={() => setPendingUser(u)}
                    >
                      {u.is_active ? 'Disable' : 'Reactivate'}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {/* Pagination */}
          <div className="flex items-center justify-between gap-3 mt-4 px-1">
            <p className="text-xs text-muted">
              Page {page} of {totalPages} · {total} user{total === 1 ? '' : 's'}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={offset === 0}
                onClick={() => { const o = Math.max(0, offset - PAGE_SIZE); setOffset(o); setLoading(true); setError(''); void load(appliedQ, o); }}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={offset + PAGE_SIZE >= total}
                onClick={() => { const o = offset + PAGE_SIZE; setOffset(o); setLoading(true); setError(''); void load(appliedQ, o); }}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      <Dialog
        open={!!pendingUser}
        onClose={() => setPendingUser(null)}
        title={pendingUser?.is_active ? 'Disable account?' : 'Reactivate account?'}
        description={
          pendingUser?.is_active
            ? `${pendingUser?.email} will no longer be able to sign in. You can reactivate them later.`
            : `${pendingUser?.email} will regain access to the platform.`
        }
        confirmLabel={pendingUser?.is_active ? 'Disable' : 'Reactivate'}
        confirmVariant={pendingUser?.is_active ? 'danger' : 'primary'}
        onConfirm={() => { if (pendingUser) void toggle(pendingUser); }}
      >
        <p className="text-sm text-muted">This change takes effect immediately.</p>
      </Dialog>

    </div>
  );
};
