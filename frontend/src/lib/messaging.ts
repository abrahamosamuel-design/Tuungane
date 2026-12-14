import { apiClient } from "./api";

/**
 * Open an existing conversation for this (request, customer, provider) tuple
 * or create one if it doesn't exist. Returns the conversation id.
 */
export async function startOrGetConversation(opts: {
  serviceRequestId: string;
  providerId: string;
  providerResponseId?: string | null;
}): Promise<string> {
  const payload: any = {
    _provider_id: opts.providerId,
  };
  if (opts.serviceRequestId) payload._service_request_id = opts.serviceRequestId;
  if (opts.providerResponseId) payload._provider_response_id = opts.providerResponseId;

  return conversationIdFrom(await apiClient.post("/messages/start", payload));
}

/**
 * Open or create a direct conversation (no service request) between the
 * signed-in customer and a provider. Returns the conversation id.
 */
export async function startDirectConversation(providerId: string): Promise<string> {
  return conversationIdFrom(await apiClient.post("/messages/start-direct", { _provider_id: providerId }));
}

export async function markConversationRead(conversationId: string) {
  try {
    await apiClient.post(`/messages/${conversationId}/read`, {});
  } catch (error) {
    console.error("Failed to mark read:", error);
  }
}

export async function getUnreadMessageCount(): Promise<number> {
  try {
    const { data: res } = await apiClient("/messages/unread-count");
    return res.data || 0;
  } catch (error) {
    return 0;
  }
}

/** The API answers `{ data: "<conversation id>" }` (sometimes nested once more). */
function conversationIdFrom(res: any): string {
  let v = res;
  for (let i = 0; i < 3 && v && typeof v === "object"; i++) v = v.data ?? v.id;
  if (typeof v !== "string" || !v) throw new Error("Couldn’t open the conversation. Please try again.");
  return v;
}
