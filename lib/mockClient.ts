import type Anthropic from "@anthropic-ai/sdk";
import type { MessagesClient } from "./analyze";
import type { LoadExtraction } from "./schema";

/**
 * Offline stand-in for Claude, used ONLY when MOCK_AI=1.
 * Lets you run the app, E2E checks and Lighthouse without an API key or
 * spending credits. It returns the same fixture for every input, so it is
 * never enabled in production (see DEPLOYMENT_CHECKLIST.md).
 */
export const SAMPLE_EXTRACTION: LoadExtraction = {
  broker: "Summit Freight Brokers (Jake Moreno)",
  loadNumber: "SF-48213",
  pickup: { location: "Sysco Dallas, 1200 Industrial Blvd, Dallas TX", date: "12/18 0700-1100 FCFS" },
  delivery: { location: "Kroger DC, Forest Park GA", date: "12/19 appt 1400" },
  equipment: "53' Reefer",
  temperature: "34F continuous",
  weightLbs: 41500,
  rateUsd: 1450,
  loadedMiles: 781,
  deadheadMiles: null,
  detention: null,
  lumper: "Receiver pays, get receipt",
  paymentTerms: "Quick pay 3% fee or net 45",
  aiFlags: [
    { severity: "high", message: "Late delivery fine of $250 per hour — confirm the appointment is realistic." },
    { severity: "medium", message: "Net 45 payment terms are longer than the usual 30 days." },
  ],
};

export function createMockClient(delayMs = 600): MessagesClient {
  return {
    messages: {
      async create() {
        await new Promise((r) => setTimeout(r, delayMs));
        return {
          id: "msg_mock",
          type: "message",
          role: "assistant",
          model: "mock",
          stop_reason: "tool_use",
          stop_sequence: null,
          content: [{ type: "tool_use", id: "toolu_mock", name: "record_load", input: SAMPLE_EXTRACTION }],
          usage: { input_tokens: 0, output_tokens: 0 },
        } as unknown as Anthropic.Message;
      },
    },
  };
}
