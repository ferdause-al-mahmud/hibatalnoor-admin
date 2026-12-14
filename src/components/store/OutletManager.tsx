"use client";

import Image from "next/image";
import { useState } from "react";
import { ArrowDown, ArrowUp, Clock, MapPin, Pencil, Phone, Plus, Store, Trash2 } from "lucide-react";
import { SingleImagePicker } from "@/components/media/ImagePicker";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, Input, Switch, Textarea } from "@/components/ui/Field";
import { ConfirmButton, Modal, useAction } from "@/components/ui/client";
import { EmptyState } from "@/components/ui/Page";
import { deleteOutlet, moveOutlet, saveOutlet, type OutletInput } from "@/lib/actions/store-extras";

export type OutletRow = OutletInput & { id: string };

const blank: OutletInput = { name: "", address: "", city: "Dhaka", phone: "", hours: "", mapUrl: "", image: null, isActive: true };

export function OutletManager({ outlets }: { outlets: OutletRow[] }) {
  const [editing, setEditing] = useState<{ id: string | null; input: OutletInput } | null>(null);
  const { pending, run } = useAction();

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setEditing({ id: null, input: blank })}>
          <Plus /> Add outlet
        </Button>
      </div>
      {outlets.length === 0 ? (
        <Card>
          <EmptyState description="Physical shops appear on the storefront's Store locator page." icon={<Store />} title="No outlets yet" />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {outlets.map((outlet, index) => (
            <Card className="overflow-hidden" key={outlet.id}>
              <div className="relative aspect-[16/9] bg-surface-muted">
                {outlet.image ? (
                  <Image alt="" className="object-cover" fill sizes="(max-width: 768px) 100vw, 33vw" src={outlet.image} />
                ) : (
                  <span className="grid size-full place-items-center text-subtle">
                    <Store className="size-8" />
                  </span>
                )}
              </div>
              <div className="grid gap-2 p-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-brand-ink">{outlet.name}</p>
                  {outlet.isActive ? <Badge tone="good">Shown</Badge> : <Badge>Hidden</Badge>}
                </div>
                <p className="flex items-start gap-2 text-muted">
                  <MapPin className="mt-0.5 size-4 shrink-0" /> {outlet.address}
                </p>
                {outlet.phone && (
                  <p className="flex items-center gap-2 text-muted">
                    <Phone className="size-4" /> {outlet.phone}
                  </p>
                )}
                {outlet.hours && (
                  <p className="flex items-center gap-2 text-muted">
                    <Clock className="size-4" /> {outlet.hours}
                  </p>
                )}
                <div className="mt-1 flex justify-end gap-1">
                  <Button aria-label="Move up" disabled={pending || index === 0} onClick={() => run(() => moveOutlet(outlet.id, -1))} size="icon" variant="ghost">
                    <ArrowUp />
                  </Button>
                  <Button aria-label="Move down" disabled={pending || index === outlets.length - 1} onClick={() => run(() => moveOutlet(outlet.id, 1))} size="icon" variant="ghost">
                    <ArrowDown />
                  </Button>
                  <Button aria-label="Edit" onClick={() => setEditing({ id: outlet.id, input: outlet })} size="icon" variant="ghost">
                    <Pencil />
                  </Button>
                  <ConfirmButton action={() => deleteOutlet(outlet.id)} aria-label="Delete" size="icon" title={`Delete ${outlet.name}?`}>
                    <Trash2 />
                  </ConfirmButton>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      {editing && <OutletDialog editing={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function OutletDialog({ editing, onClose }: { editing: { id: string | null; input: OutletInput }; onClose: () => void }) {
  const [input, setInput] = useState(editing.input);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { pending, run } = useAction();
  const update = (patch: Partial<OutletInput>) => setInput((current) => ({ ...current, ...patch }));

  return (
    <Modal
      footer={
        <>
          <Button onClick={onClose} variant="secondary">
            Cancel
          </Button>
          <Button
            loading={pending}
            onClick={() =>
              run(
                async () => {
                  const result = await saveOutlet(input, editing.id);
                  if (!result.ok) setErrors(result.fieldErrors ?? {});
                  return result;
                },
                { onSuccess: onClose },
              )
            }
          >
            Save outlet
          </Button>
        </>
      }
      onClose={onClose}
      open
      size="lg"
      title={editing.id ? `Edit ${editing.input.name}` : "Add outlet"}
    >
      <div className="grid gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
        <Field label="Photo" optional>
          <SingleImagePicker aspect="aspect-[4/3]" onChange={(image) => update({ image })} value={input.image || null} />
        </Field>
        <div className="grid content-start gap-4 sm:grid-cols-2">
          <Field error={errors.name} htmlFor="outlet-name" label="Name">
            <Input autoFocus id="outlet-name" onChange={(event) => update({ name: event.target.value })} placeholder="Mirpur outlet" value={input.name} />
          </Field>
          <Field htmlFor="outlet-city" label="City" optional>
            <Input id="outlet-city" onChange={(event) => update({ city: event.target.value })} value={input.city} />
          </Field>
          <Field className="sm:col-span-2" error={errors.address} htmlFor="outlet-address" label="Address">
            <Textarea className="min-h-16" id="outlet-address" onChange={(event) => update({ address: event.target.value })} value={input.address} />
          </Field>
          <Field htmlFor="outlet-phone" label="Phone" optional>
            <Input id="outlet-phone" onChange={(event) => update({ phone: event.target.value })} value={input.phone} />
          </Field>
          <Field htmlFor="outlet-hours" label="Opening hours" optional>
            <Input id="outlet-hours" onChange={(event) => update({ hours: event.target.value })} placeholder="10 AM – 10 PM, Friday from 3 PM" value={input.hours} />
          </Field>
          <Field className="sm:col-span-2" error={errors.mapUrl} hint="Shown as “Get directions”." htmlFor="outlet-map" label="Google Maps link" optional>
            <Input id="outlet-map" onChange={(event) => update({ mapUrl: event.target.value })} placeholder="https://maps.app.goo.gl/…" value={input.mapUrl} />
          </Field>
          <Switch checked={input.isActive} className="rounded-lg border border-line p-3 sm:col-span-2" label="Show on the store locator" onChange={(event) => update({ isActive: event.target.checked })} />
        </div>
      </div>
    </Modal>
  );
}
