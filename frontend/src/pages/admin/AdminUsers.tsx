import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Loading } from '../../components/ui/Loading';
import { ApiError, api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { AdminUser, AdminUserList } from '../../types/admin';

export const AdminUsers = () => {
  const [items, setItems] = useState<AdminUser[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (query = '') => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (query?.trim()) params.set('q', query.trim());
      const data = await api.get<AdminUserList>(`/api/v1/admin/users${params.toString() ? `?${params}` : ''}`);
      setItems(data.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api.get<AdminUserList>('/api/v1/admin/users')
      .then((data) => {
        if (!active) return;
        setItems(data.items);
        setError('');
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load users.');
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const toggle = async (user: AdminUser) => {
    const action = user.is_active ? 'disable' : 'reactivate';
    if (!window.confirm(`${action[0].toUpperCase() + action.slice(1)} ${user.email}?`)) return;
    setBusyId(user.id);
    setError('');
    try {
      const updated = await api.patch<AdminUser>(`/api/v1/admin/users/${user.id}`, { is_active: !user.is_active });
      setItems((cur) => cur.map((u) => (u.id === updated.id ? updated : u)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update user.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">User management</h1>
        <p className="text-sm text-slate-600 mt-1">View accounts and manage access. Sensitive credentials are never shown.</p>
      </div>

      <Card className="mb-4">
        <form className="flex gap-3" onSubmit={(e) => { e.preventDefault(); void load(q); }}>
          <div className="flex-1"><Input label="Search by name or email" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search users..." /></div>
          <div className="self-end"><Button type="submit" variant="secondary">Search</Button></div>
        </form>
      </Card>

      {error && <div className="mb-4 bg-red-50 border border-red-100 text-red-800 rounded-md p-4 text-sm">{error}</div>}
      {loading ? <Loading>Loading users...</Loading> : (
        <Card className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 border-b border-slate-200">
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 pr-4">Role</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">Created</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {items.map((u) => (
                <tr key={u.id} className="border-b border-slate-100 align-top">
                  <td className="py-3 pr-4 text-slate-900">{u.full_name}</td>
                  <td className="py-3 pr-4 text-slate-600">{u.email}</td>
                  <td className="py-3 pr-4">{u.role}</td>
                  <td className="py-3 pr-4">{u.is_active ? <span className="text-green-700">Active</span> : <span className="text-red-700">Disabled</span>}</td>
                  <td className="py-3 pr-4 text-slate-600">{formatDateTime(u.created_at)}</td>
                  <td className="py-3">
                    <Button variant={u.is_active ? 'danger' : 'secondary'} disabled={busyId === u.id} onClick={() => void toggle(u)}>
                      {busyId === u.id ? 'Saving...' : u.is_active ? 'Disable' : 'Reactivate'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {items.length === 0 && <p className="text-sm text-slate-500 py-4">No users found.</p>}
        </Card>
      )}
    </div>
  );
};
