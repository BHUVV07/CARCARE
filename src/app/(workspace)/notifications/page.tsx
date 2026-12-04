"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Bell, Send, Save, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface TemplateRow {
  id: string;
  event_type: string;
  channel: string;
  name: string;
  body_template: string;
  schedule_offset_hours: number;
  is_active: boolean;
}

export default function NotificationsPage() {
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [notifications, setNotifications] = useState<Array<{ id: string; event_type: string; channel: string; recipient: string; message_body: string; status: string; created_at: string; customers: { full_name: string } | null }>>([]);
  const [customers, setCustomers] = useState<Array<{ id: string; full_name: string; mobile: string; email: string | null }>>([]);
  const [sending, setSending] = useState(false);

  const [compose, setCompose] = useState({
    customer_id: "",
    channel: "whatsapp",
    event_type: "customer_followup",
    recipient: "",
    message_body: "",
  });

  const loadAll = useCallback(async () => {
    const [nRes, cRes] = await Promise.all([fetch("/api/notifications"), fetch("/api/customers")]);
    if (nRes.ok) {
      const d = await nRes.json();
      setTemplates(d.templates || []);
      setNotifications(d.notifications || []);
    }
    if (cRes.ok) setCustomers((await cRes.json()).customers || []);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(compose),
      });
      if (res.ok) {
        setCompose({ ...compose, message_body: "" });
        await loadAll();
      }
    } finally {
      setSending(false);
    }
  };

  const saveTemplate = async (tpl: TemplateRow) => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(tpl),
    });
    loadAll();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Customer Notifications (WhatsApp / SMS / Email)</h1>
        <p className="text-xs text-muted-foreground">
          Automated templates, manual follow-ups & promotional messages with strict opt-out enforcement
        </p>
      </div>

      <Tabs defaultValue="send">
        <TabsList>
          <TabsTrigger value="send">Send & Delivery Log ({notifications.length})</TabsTrigger>
          <TabsTrigger value="templates">Message Templates ({templates.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="send" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Send className="h-4 w-4 text-primary" /> Dispatch Customer Message
              </CardTitle>
              <CardDescription>
                Automatically verifies customer WhatsApp/SMS/Marketing opt-in consent before dispatch.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSend} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-4">
                  <Select
                    value={compose.customer_id}
                    onValueChange={(v) => {
                      const c = customers.find((x) => x.id === v);
                      setCompose({
                        ...compose,
                        customer_id: v,
                        recipient: compose.channel === "email" ? c?.email || "" : c?.mobile || "",
                      });
                    }}
                  >
                    <SelectTrigger><SelectValue placeholder="Customer..." /></SelectTrigger>
                    <SelectContent>
                      {customers.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.full_name} ({c.mobile})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={compose.channel} onValueChange={(v) => setCompose({ ...compose, channel: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="whatsapp">WhatsApp</SelectItem>
                      <SelectItem value="sms">SMS</SelectItem>
                      <SelectItem value="email">Email</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={compose.event_type} onValueChange={(v) => setCompose({ ...compose, event_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="customer_followup">Customer Follow-up</SelectItem>
                      <SelectItem value="payment_reminder">Payment Reminder</SelectItem>
                      <SelectItem value="tyre_inspection_reminder">Tyre Inspection</SelectItem>
                      <SelectItem value="alignment_reminder">Alignment Reminder</SelectItem>
                      <SelectItem value="promotional_offer">Promotional Offer</SelectItem>
                    </SelectContent>
                  </Select>

                  <Input
                    required
                    placeholder="Recipient mobile / email"
                    value={compose.recipient}
                    onChange={(e) => setCompose({ ...compose, recipient: e.target.value })}
                  />
                </div>
                <Textarea
                  required
                  placeholder="Enter message body..."
                  value={compose.message_body}
                  onChange={(e) => setCompose({ ...compose, message_body: e.target.value })}
                />
                <Button type="submit" disabled={sending}>
                  {sending && <Loader2 className="h-4 w-4 animate-spin" />} Queue / Send Notification
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Bell className="h-4 w-4 text-primary" /> Notification Audit Log
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Channel & Event</TableHead>
                    <TableHead>Recipient</TableHead>
                    <TableHead>Message</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {notifications.map((n) => (
                    <TableRow key={n.id}>
                      <TableCell className="text-xs">{new Date(n.created_at).toLocaleString("en-IN")}</TableCell>
                      <TableCell className="text-xs">
                        <Badge variant="outline" className="uppercase mr-1">{n.channel}</Badge>
                        {n.event_type}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{n.recipient}</TableCell>
                      <TableCell className="text-xs max-w-md truncate">{n.message_body}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            n.status === "sent" || n.status === "delivered"
                              ? "success"
                              : n.status === "opted_out_skipped"
                              ? "destructive"
                              : "warning"
                          }
                        >
                          {n.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="templates" className="space-y-3">
          {templates.map((tpl, idx) => (
            <Card key={tpl.id} className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-sm">{tpl.name}</p>
                  <p className="text-xs text-muted-foreground uppercase">
                    {tpl.channel} • {tpl.event_type}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Label className="text-xs">Active</Label>
                  <Switch
                    checked={tpl.is_active}
                    onCheckedChange={(v) => {
                      const next = [...templates];
                      next[idx].is_active = v;
                      setTemplates(next);
                    }}
                  />
                </div>
              </div>
              <Textarea
                value={tpl.body_template}
                onChange={(e) => {
                  const next = [...templates];
                  next[idx].body_template = e.target.value;
                  setTemplates(next);
                }}
              />
              <div className="flex justify-end">
                <Button size="sm" variant="outline" onClick={() => saveTemplate(tpl)}>
                  <Save className="h-3.5 w-3.5" /> Save Template
                </Button>
              </div>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
