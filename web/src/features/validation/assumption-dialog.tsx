"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

import { DIALOG_COPY } from "@/features/run/run-page-copy";
import { Button } from "@/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/dialog";
import { Label } from "@/ui/label";
import { Textarea } from "@/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/select";

import { ASSUMPTION_TYPE_LABEL } from "./validation-labels";
import type { ValidationMutations } from "./use-validation-mutations";

const TYPE_OPTIONS = Object.keys(ASSUMPTION_TYPE_LABEL);

export function AssumptionDialog({
  open,
  onOpenChange,
  mutations,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mutations: ValidationMutations;
}) {
  const { createAssumptionMutation } = mutations;
  const [statement, setStatement] = useState("");
  const [type, setType] = useState("demand");

  const handleClose = (next: boolean) => {
    if (!next) {
      setStatement("");
      setType("demand");
    }
    onOpenChange(next);
  };

  const trimmed = statement.trim();
  const canSave = trimmed.length >= 8;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add assumption</DialogTitle>
          <DialogDescription>
            Name one bet that must be true for this idea to work. You can test it later with
            evidence or an experiment.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="assumption-type">Type</Label>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger id="assumption-type" className="min-h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TYPE_OPTIONS.map((value) => (
                <SelectItem key={value} value={value}>
                  {ASSUMPTION_TYPE_LABEL[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="assumption-statement">Assumption</Label>
          <Textarea
            id="assumption-statement"
            rows={3}
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
            placeholder="e.g. Founders will pay for on-device classification before shipping hardware"
            autoFocus
          />
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => handleClose(false)}>
            {DIALOG_COPY.cancel}
          </Button>
          <Button
            type="button"
            disabled={!canSave || createAssumptionMutation.isPending}
            onClick={() =>
              createAssumptionMutation.mutate(
                { statement: trimmed, type },
                { onSuccess: () => handleClose(false) },
              )
            }
          >
            {createAssumptionMutation.isPending ? (
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
            ) : null}
            {DIALOG_COPY.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
