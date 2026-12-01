import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Edit3,
  Eye,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  allocateResponseTeams,
  createResponseTeam,
  deleteResponseTeam,
  updateAllocationStatus,
  updateResponseTeam,
} from '../../lib/api';
import type {
  AssessmentResourceRequest,
  ResponseDashboardResponse,
  ResponseTeam,
  TeamCategory,
  UnitStatus,
} from '../../types/system';

interface ResponseUnitsPanelProps {
  dashboard: ResponseDashboardResponse;
  search: string;
  onSearchChange: (v: string) => void;
  onRefresh: () => void;
}

const CATEGORIES: TeamCategory[] = [
  'Rescue',
  'Medical',
  'Fire and Safety',
  'Transportation',
  'Engineering Support',
];

const STATUSES: UnitStatus[] = [
  'Available',
  'Assigned',
  'En Route',
  'On Site',
  'Completed',
  'Unavailable',
];

const STATUS_BADGE: Record<UnitStatus, string> = {
  Available: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  Assigned: 'border-sky-200 bg-sky-50 text-sky-800',
  'En Route': 'border-amber-200 bg-amber-50 text-amber-800',
  'On Site': 'border-indigo-200 bg-indigo-50 text-indigo-800',
  Completed: 'border-slate-200 bg-slate-100 text-slate-700',
  Unavailable: 'border-red-200 bg-red-50 text-red-800',
};

export function ResponseUnitsPanel({
  dashboard,
  search,
  onSearchChange,
  onRefresh,
}: ResponseUnitsPanelProps) {
  const [showTeamForm, setShowTeamForm] = useState(false);
  const [editingTeam, setEditingTeam] = useState<ResponseTeam | null>(null);
  const [viewingTeam, setViewingTeam] = useState<ResponseTeam | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<TeamCategory>('Rescue');
  const [personnelCount, setPersonnelCount] = useState(6);
  const [baseLocation, setBaseLocation] = useState('');
  const [contactChannel, setContactChannel] = useState('');
  const [teamStatus, setTeamStatus] = useState<UnitStatus>('Available');
  const [notes, setNotes] = useState('');

  // Allocation state
  const [allocTarget, setAllocTarget] = useState<AssessmentResourceRequest | null>(
    null,
  );
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [approvedBy, setApprovedBy] = useState('');
  const [humanApproved, setHumanApproved] = useState(false);
  const [allocNotes, setAllocNotes] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openAddTeam = () => {
    setEditingTeam(null);
    setName('');
    setCategory('Rescue');
    setPersonnelCount(6);
    setBaseLocation('');
    setContactChannel('');
    setTeamStatus('Available');
    setNotes('');
    setShowTeamForm(true);
  };

  const openEditTeam = (team: ResponseTeam) => {
    setEditingTeam(team);
    setName(team.name);
    setCategory(team.category);
    setPersonnelCount(team.personnel_count);
    setBaseLocation(team.base_location);
    setContactChannel(team.contact_channel || '');
    setTeamStatus(team.status);
    setNotes(team.notes || '');
    setShowTeamForm(true);
  };

  const handleSaveTeam = async (e: FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError(null);
    try {
      if (editingTeam) {
        await updateResponseTeam(editingTeam.team_id, {
          name,
          category,
          personnel_count: personnelCount,
          base_location: baseLocation,
          contact_channel: contactChannel || null,
          status: teamStatus,
          notes: notes || null,
        });
      } else {
        await createResponseTeam({
          name,
          category,
          personnel_count: personnelCount,
          base_location: baseLocation,
          contact_channel: contactChannel || undefined,
          status: teamStatus,
          notes: notes || undefined,
        });
      }
      setShowTeamForm(false);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save team.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteTeam = async (teamId: string) => {
    setError(null);
    try {
      await deleteResponseTeam(teamId);
      if (viewingTeam?.team_id === teamId) setViewingTeam(null);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete team.');
    }
  };

  const handleQuickStatus = async (teamId: string, status: UnitStatus) => {
    setError(null);
    try {
      await updateResponseTeam(teamId, { status });
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleAllocateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!allocTarget) return;
    setIsSaving(true);
    setError(null);
    try {
      await allocateResponseTeams({
        assessment_id: allocTarget.assessment_id,
        team_ids: selectedTeamIds,
        human_approved: humanApproved,
        approved_by: approvedBy,
        notes: allocNotes || undefined,
      });
      setAllocTarget(null);
      setSelectedTeamIds([]);
      setApprovedBy('');
      setHumanApproved(false);
      setAllocNotes('');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Allocation failed.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAllocationStatus = async (allocId: string, status: UnitStatus) => {
    setError(null);
    try {
      await updateAllocationStatus(allocId, status);
      onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update allocation status.',
      );
    }
  };

  const availableTeams = dashboard.teams.filter((t) => t.status === 'Available');
  const { summary } = dashboard;

  return (
    <div className="space-y-6">
      {/* 1. Resource Dashboard Summary Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: 'Total Teams', value: summary.total_teams, tone: 'text-slate-900' },
          { label: 'Available Teams', value: summary.available_teams, tone: 'text-emerald-700' },
          { label: 'Currently Assigned', value: summary.assigned_teams, tone: 'text-sky-700' },
          { label: 'Unavailable Teams', value: summary.unavailable_teams, tone: 'text-red-700' },
          { label: 'Pending Requests', value: summary.pending_requests, tone: 'text-amber-700' },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs"
          >
            <div className="text-xs font-medium text-slate-500">{card.label}</div>
            <div className={`mt-1.5 font-mono text-xl font-semibold ${card.tone}`}>
              {card.value}
            </div>
          </div>
        ))}
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* 2. Team Management */}
      <section className="rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Response Team Registry
            </h3>
            <p className="text-xs text-slate-500">
              Manage real team availability across Rescue, Medical, Fire, Transport, and Engineering.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search teams..."
                className="rounded-md border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={openAddTeam}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Team</span>
            </button>
          </div>
        </div>

        {showTeamForm && (
          <form
            onSubmit={handleSaveTeam}
            className="border-b border-slate-200 bg-slate-50/70 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">
                {editingTeam ? `Edit Team: ${editingTeam.team_id}` : 'Register New Response Team'}
              </span>
              <button
                type="button"
                onClick={() => setShowTeamForm(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Team Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Alpha Urban Rescue"
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TeamCategory)}
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Personnel Count *
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  required
                  value={personnelCount}
                  onChange={(e) => setPersonnelCount(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Base Location *
                </label>
                <input
                  type="text"
                  required
                  value={baseLocation}
                  onChange={(e) => setBaseLocation(e.target.value)}
                  placeholder="e.g., North Station Depot"
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Contact Channel
                </label>
                <input
                  type="text"
                  value={contactChannel}
                  onChange={(e) => setContactChannel(e.target.value)}
                  placeholder="e.g., VHF Ch-4"
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Availability Status
                </label>
                <select
                  value={teamStatus}
                  onChange={(e) => setTeamStatus(e.target.value as UnitStatus)}
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Equipment or readiness notes (optional)"
                className="flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                disabled={isSaving}
                className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : editingTeam ? 'Save Changes' : 'Register Team'}
              </button>
            </div>
          </form>
        )}

        {dashboard.teams.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No response teams registered yet. Click <strong>Add Team</strong> to register
            real available units (no mock teams are pre-populated).
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Unit ID</th>
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Personnel</th>
                  <th className="px-4 py-2.5">Base Location</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dashboard.teams.map((team) => (
                  <tr key={team.team_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                      {team.team_id}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {team.name}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{team.category}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">
                      {team.personnel_count}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{team.base_location}</td>
                    <td className="px-4 py-2.5">
                      <select
                        value={team.status}
                        onChange={(e) =>
                          void handleQuickStatus(
                            team.team_id,
                            e.target.value as UnitStatus,
                          )
                        }
                        className={`rounded border px-2 py-1 font-mono text-[11px] font-medium ${STATUS_BADGE[team.status]}`}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s} className="bg-white text-slate-900">
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewingTeam(team)}
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="View details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditTeam(team)}
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="Edit team"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteTeam(team.team_id)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete team"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {viewingTeam && (
        <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs text-xs space-y-2">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="font-semibold text-slate-900">
              Team Details: {viewingTeam.name} ({viewingTeam.team_id})
            </span>
            <button
              type="button"
              onClick={() => setViewingTeam(null)}
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono text-[11px]">
            <div>Category: {viewingTeam.category}</div>
            <div>Personnel: {viewingTeam.personnel_count}</div>
            <div>Base: {viewingTeam.base_location}</div>
            <div>Contact: {viewingTeam.contact_channel || '—'}</div>
          </div>
          {viewingTeam.notes && (
            <p className="text-slate-600">Notes: {viewingTeam.notes}</p>
          )}
        </section>
      )}

      {/* 3. Assessment Resource Requests & Allocation */}
      <section className="rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Assessment Queue Resource Requests
          </h3>
          <p className="text-xs text-slate-500">
            Derived from active Assessment Queue records; human approval is required before allocation.
          </p>
        </div>

        {dashboard.requests.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No active resource requests from the Assessment Queue.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {dashboard.requests.map((req) => (
              <div
                key={req.assessment_id}
                className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      {req.assessment_id}
                    </span>
                    <span className="text-xs font-medium text-slate-800">
                      {req.title}
                    </span>
                    <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px]">
                      {req.priority_tier} ({req.priority_score})
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-600">
                    Requested:{' '}
                    {Object.entries(req.requested_by_category)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(', ')}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Recommendation: <strong>{req.feasible_recommendation}</strong>
                    {Object.keys(req.shortages_by_category).length > 0 && (
                      <span className="ml-2 text-red-700 font-mono">
                        Shortages:{' '}
                        {Object.entries(req.shortages_by_category)
                          .map(([k, v]) => `${k}: -${v}`)
                          .join(', ')}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setAllocTarget(req);
                    setSelectedTeamIds([]);
                    setHumanApproved(false);
                  }}
                  disabled={availableTeams.length === 0}
                  className="self-start rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 lg:self-center"
                >
                  Allocate Available Teams
                </button>
              </div>
            ))}
          </div>
        )}

        {allocTarget && (
          <form
            onSubmit={handleAllocateSubmit}
            className="border-t border-slate-200 bg-slate-50 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">
                Allocate Teams to {allocTarget.assessment_id} ({allocTarget.title})
              </span>
              <button
                type="button"
                onClick={() => setAllocTarget(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 rounded border border-slate-200 bg-white">
              {availableTeams.map((t) => {
                const checked = selectedTeamIds.includes(t.team_id);
                return (
                  <label
                    key={t.team_id}
                    className="flex cursor-pointer items-center justify-between px-3 py-2 text-xs hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedTeamIds((prev) =>
                            prev.includes(t.team_id)
                              ? prev.filter((id) => id !== t.team_id)
                              : [...prev, t.team_id],
                          )
                        }
                      />
                      <span className="font-medium text-slate-900">{t.name}</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        ({t.category})
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {t.base_location}
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                value={approvedBy}
                onChange={(e) => setApprovedBy(e.target.value)}
                placeholder="Authorised Reviewer Name *"
                className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={allocNotes}
                onChange={(e) => setAllocNotes(e.target.value)}
                placeholder="Allocation notes (optional)"
                className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs"
              />
            </div>

            <label className="flex items-start gap-2 rounded border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-950">
              <input
                type="checkbox"
                checked={humanApproved}
                onChange={(e) => setHumanApproved(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <ShieldAlert className="mr-1 inline h-3.5 w-3.5 text-amber-600" />
                I confirm authorised human approval for this resource allocation (advisory record only; no automated real-world dispatch).
              </span>
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSaving || selectedTeamIds.length === 0 || !humanApproved}
                className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {isSaving ? 'Allocating...' : 'Confirm Allocation'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 4. Allocation History */}
      <section className="rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">Allocation History</h3>
        </div>

        {dashboard.allocations.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No resource allocations recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2">Alloc ID</th>
                  <th className="px-4 py-2">Team</th>
                  <th className="px-4 py-2">Assessment</th>
                  <th className="px-4 py-2">Approved By</th>
                  <th className="px-4 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dashboard.allocations.map((al) => (
                  <tr key={al.allocation_id}>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                      {al.allocation_id}
                    </td>
                    <td className="px-4 py-2.5">
                      {al.team_name}{' '}
                      <span className="font-mono text-[11px] text-slate-500">
                        ({al.team_category})
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-700">
                      {al.assessment_id} — {al.assessment_title}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{al.approved_by}</td>
                    <td className="px-4 py-2.5">
                      <select
                        value={al.status}
                        onChange={(e) =>
                          void handleAllocationStatus(
                            al.allocation_id,
                            e.target.value as UnitStatus,
                          )
                        }
                        className={`rounded border px-2 py-1 font-mono text-[11px] font-medium ${STATUS_BADGE[al.status]}`}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s} className="bg-white text-slate-900">
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
