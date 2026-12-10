import type { UiMessage } from './types';

/** How a dealership card renders in the transcript. */
export type DealershipVariant = 'full' | 'compact' | 'hidden';

/** Key for one card in one message, as used by `dealershipVariants`. */
export const cardKey = (messageId: string, index: number) => `${messageId}#${index}`;

const linkSignature = (links: Array<{ key: string; url: string }>) =>
    links
        .map((l) => `${l.key}=${l.url}`)
        .sort()
        .join('|');

/**
 * The server attaches the store's handoff card to most replies. Shown every time it buries the
 * conversation, so the transcript presents it once in full per store, then:
 * - `hidden` when the reply directly before already showed the same buttons for that store;
 * - `compact` (buttons only, no name/address/note) otherwise, so new relevant actions stay one tap away.
 * Cards of any other kind are untouched.
 */
export function dealershipVariants(messages: readonly UiMessage[]): Map<string, DealershipVariant> {
    const out = new Map<string, DealershipVariant>();
    const introduced = new Set<string>();
    // Store id -> link signature shown in the previous assistant message (only that one message).
    let previous = new Map<string, string>();
    for (const m of messages) {
        if (m.role !== 'assistant') continue;
        const current = new Map<string, string>();
        (m.cards ?? []).forEach((card, i) => {
            if (card.kind !== 'dealership') return;
            const sig = linkSignature(card.links);
            let variant: DealershipVariant;
            if (!introduced.has(card.storeId)) variant = 'full';
            else if (previous.get(card.storeId) === sig || current.get(card.storeId) === sig) variant = 'hidden';
            else variant = 'compact';
            introduced.add(card.storeId);
            current.set(card.storeId, sig);
            out.set(cardKey(m.id, i), variant);
        });
        // A staff or system message in between does not reset what the customer just saw.
        if (current.size || m.author === 'ai' || m.author === undefined) previous = current;
    }
    return out;
}
