"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Paper,
  Snackbar,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { fetchWithCookie } from "@/utils/apiClient2";
import { apiRoutes } from "@/utils/api";

/**
 * Tenant Admin > User Management Portal > Clear Approve.
 * Portal users allowed to modify an APPROVED attendance record, each with a
 * clear-approve password (stored hashed in the tenant's clear_approve table).
 * A user may have only one active entry; the server checks it too.
 */

const MIN_PASSWORD_LENGTH = 4;

const entrySchema = z.object({
  clear_approve_id: z.number(),
  user_id: z.number(),
  name: z.string(),
  email_id: z.string(),
  active: z.coerce.number().transform((n) => n === 1),
  updated_date_time: z.string().nullable(),
});
const userSchema = z.object({
  user_id: z.number(),
  name: z.string(),
  email_id: z.string(),
});
const responseSchema = z.object({
  data: z.array(entrySchema),
  users: z.array(userSchema),
});
type Entry = z.infer<typeof entrySchema>;
type PortalUser = z.infer<typeof userSchema>;

type FormState = {
  /** null = adding a new entry */
  entry: Entry | null;
  user: PortalUser | null;
  password: string;
  confirm: string;
  active: boolean;
};

const blankForm: FormState = {
  entry: null,
  user: null,
  password: "",
  confirm: "",
  active: true,
};

const userLabel = (u: { name: string; email_id: string }) =>
  u.email_id ? `${u.name || u.email_id} (${u.email_id})` : u.name;

export default function ClearApprovePage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [users, setUsers] = useState<PortalUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<FormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [snackbar, setSnackbar] = useState<{
    message: string;
    severity: "success" | "error";
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await fetchWithCookie<unknown>(apiRoutes.CLEAR_APPROVE_LIST, "GET");
    const parsed = responseSchema.safeParse(result.data);
    if (result.error || !parsed.success) {
      setSnackbar({
        message: result.error || "Unexpected response from server",
        severity: "error",
      });
    } else {
      setEntries(parsed.data.data);
      setUsers(parsed.data.users);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Users that already have an active entry (one active entry per user).
  const activeUserIds = useMemo(
    () => new Set(entries.filter((e) => e.active).map((e) => e.user_id)),
    [entries],
  );

  const openAdd = () => {
    setFormError(null);
    setForm({ ...blankForm });
  };

  const openEdit = (entry: Entry) => {
    setFormError(null);
    setForm({
      ...blankForm,
      entry,
      user: { user_id: entry.user_id, name: entry.name, email_id: entry.email_id },
      active: entry.active,
    });
  };

  const handleSave = useCallback(async () => {
    if (!form) return;
    const isAdd = form.entry === null;
    if (!form.user) {
      setFormError("Select a user");
      return;
    }
    if (isAdd && activeUserIds.has(form.user.user_id)) {
      setFormError("This user already has an active Clear Approve entry");
      return;
    }
    if (
      !isAdd &&
      form.active &&
      entries.some(
        (e) =>
          e.active &&
          e.user_id === form.user!.user_id &&
          e.clear_approve_id !== form.entry!.clear_approve_id,
      )
    ) {
      setFormError("This user already has an active Clear Approve entry");
      return;
    }
    if (isAdd || form.password) {
      if (form.password.trim().length < MIN_PASSWORD_LENGTH) {
        setFormError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
        return;
      }
      if (form.password !== form.confirm) {
        setFormError("Passwords do not match");
        return;
      }
    }

    setSaving(true);
    const result = isAdd
      ? await fetchWithCookie(apiRoutes.CLEAR_APPROVE_CREATE, "POST", {
          user_id: form.user.user_id,
          password: form.password,
        })
      : await fetchWithCookie(apiRoutes.CLEAR_APPROVE_UPDATE, "POST", {
          clear_approve_id: form.entry!.clear_approve_id,
          password: form.password || null,
          active: form.active,
        });
    setSaving(false);
    if (result.error) {
      setFormError(result.error);
      return;
    }
    setForm(null);
    setSnackbar({
      message: isAdd ? "Clear Approve user added" : "Clear Approve entry updated",
      severity: "success",
    });
    void load();
  }, [form, activeUserIds, entries, load]);

  const isAdd = form?.entry === null;

  return (
    <Box className="min-h-screen p-8">
      <Box className="mx-auto max-w-5xl">
        <Box
          sx={{ mb: 4, display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}
        >
          <Box>
            <Typography variant="h5" component="h1" sx={{ fontWeight: 600, color: "primary.main" }}>
              Clear Approve
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Users who can modify approved attendance, and the password they enter to do it
            </Typography>
          </Box>
          <Button onClick={openAdd}>Add User</Button>
        </Box>

        {loading ? (
          <Paper sx={{ p: 4, textAlign: "center" }}>
            <CircularProgress size={24} />
          </Paper>
        ) : entries.length === 0 ? (
          <Alert severity="info">No Clear Approve users yet. Use Add User to create one.</Alert>
        ) : (
          <Paper sx={{ p: 3 }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>User</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Updated</TableCell>
                  <TableCell align="right">Action</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {entries.map((e) => (
                  <TableRow key={e.clear_approve_id} hover>
                    <TableCell>{e.name || `User ${e.user_id}`}</TableCell>
                    <TableCell>{e.email_id}</TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={e.active ? "Active" : "Inactive"}
                        color={e.active ? "success" : "default"}
                        variant={e.active ? "filled" : "outlined"}
                      />
                    </TableCell>
                    <TableCell>
                      {e.updated_date_time ? e.updated_date_time.replace("T", " ").slice(0, 16) : ""}
                    </TableCell>
                    <TableCell align="right">
                      <Button variant="outline" size="sm" onClick={() => openEdit(e)}>
                        Edit
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Paper>
        )}

        <Dialog
          open={form !== null}
          onClose={() => (saving ? undefined : setForm(null))}
          maxWidth="xs"
          fullWidth
        >
          <DialogTitle>{isAdd ? "Add Clear Approve User" : "Edit Clear Approve User"}</DialogTitle>
          <DialogContent>
            {form ? (
              <Box
                component="form"
                sx={{ pt: 1, display: "flex", flexDirection: "column", gap: 2 }}
                onSubmit={(ev) => {
                  ev.preventDefault();
                  void handleSave();
                }}
              >
                {isAdd ? (
                  <Autocomplete
                    size="small"
                    options={users}
                    value={form.user}
                    getOptionLabel={userLabel}
                    getOptionDisabled={(u) => activeUserIds.has(u.user_id)}
                    isOptionEqualToValue={(o, v) => o.user_id === v.user_id}
                    onChange={(_, v) => {
                      setForm((f) => (f ? { ...f, user: v } : f));
                      setFormError(null);
                    }}
                    renderOption={({ key: _key, ...props }, u) => (
                      <li key={u.user_id} {...props}>
                        {userLabel(u)}
                        {activeUserIds.has(u.user_id) ? " (already active)" : ""}
                      </li>
                    )}
                    renderInput={(params) => <TextField {...params} label="User" required />}
                  />
                ) : (
                  <TextField
                    size="small"
                    label="User"
                    value={form.user ? userLabel(form.user) : ""}
                    InputProps={{ readOnly: true }}
                  />
                )}
                <TextField
                  size="small"
                  type="password"
                  label={isAdd ? "Password" : "New Password"}
                  helperText={isAdd ? undefined : "Leave blank to keep the current password"}
                  autoComplete="new-password"
                  required={isAdd}
                  value={form.password}
                  onChange={(ev) => {
                    const password = ev.target.value;
                    setForm((f) => (f ? { ...f, password } : f));
                    setFormError(null);
                  }}
                />
                <TextField
                  size="small"
                  type="password"
                  label="Confirm Password"
                  autoComplete="new-password"
                  required={isAdd}
                  value={form.confirm}
                  onChange={(ev) => {
                    const confirm = ev.target.value;
                    setForm((f) => (f ? { ...f, confirm } : f));
                    setFormError(null);
                  }}
                />
                {!isAdd ? (
                  <FormControlLabel
                    control={
                      <Switch
                        checked={form.active}
                        onChange={(ev) => {
                          const active = ev.target.checked;
                          setForm((f) => (f ? { ...f, active } : f));
                          setFormError(null);
                        }}
                      />
                    }
                    label="Active"
                  />
                ) : null}
                {formError ? <Alert severity="error">{formError}</Alert> : null}
                {/* Lets Enter submit the form */}
                <button type="submit" hidden />
              </Box>
            ) : null}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button variant="outline" onClick={() => setForm(null)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void handleSave()} disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </DialogActions>
        </Dialog>

        <Snackbar
          open={snackbar !== null}
          autoHideDuration={4000}
          onClose={() => setSnackbar(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        >
          <Alert
            onClose={() => setSnackbar(null)}
            severity={snackbar?.severity ?? "success"}
            sx={{ width: "100%" }}
          >
            {snackbar?.message}
          </Alert>
        </Snackbar>
      </Box>
    </Box>
  );
}
