"use client";

import React from "react";
import { Dialog, DialogActions, DialogContent, DialogTitle, Stack } from "@mui/material";
import { Button } from "@/components/ui/button";

interface LeaveConfirmDialogProps {
  open: boolean;
  title: string;
  confirmLabel: string;
  saving: boolean;
  onClose: () => void;
  onConfirm: () => void;
  children: React.ReactNode;
}

export default function LeaveConfirmDialog({
  open,
  title,
  confirmLabel,
  saving,
  onClose,
  onConfirm,
  children,
}: LeaveConfirmDialogProps) {
  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>{children}</Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outline" onClick={onClose} disabled={saving}>
          Back
        </Button>
        <Button onClick={onConfirm} disabled={saving}>
          {saving ? "Please wait..." : confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
