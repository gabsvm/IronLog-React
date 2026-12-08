import { DirtySyncSection } from '../types';
import { db } from '../utils/db';

const DIRTY_SYNC_KEY = 'il_dirty_sync_sections_v1';
const DIRTY_SYNC_EVENT = 'ironlog:dirty-sync-changed';

const unique = (sections: DirtySyncSection[]) => Array.from(new Set(sections));

const writeSections = async (sections: DirtySyncSection[]) => {
    const next = unique(sections);
    await db.set(DIRTY_SYNC_KEY, next);
    window.dispatchEvent(new CustomEvent(DIRTY_SYNC_EVENT, {
        detail: { sections: next }
    }));
};

let opChain: Promise<unknown> = Promise.resolve();

const enqueueOp = <T,>(task: () => Promise<T>): Promise<T> => {
    const next = opChain.then(task, task);
    opChain = next.then(
        () => undefined,
        () => undefined,
    );
    return next;
};

export const dirtySyncState = {
    async list(): Promise<DirtySyncSection[]> {
        return enqueueOp(() => db.get<DirtySyncSection[]>(DIRTY_SYNC_KEY, []));
    },

    async mark(sections: DirtySyncSection[]) {
        if (sections.length === 0) return;
        return enqueueOp(async () => {
            const current = await db.get<DirtySyncSection[]>(DIRTY_SYNC_KEY, []);
            await writeSections([...current, ...sections]);
        });
    },

    async clear(sections?: DirtySyncSection[]) {
        return enqueueOp(async () => {
            if (!sections || sections.length === 0) {
                await writeSections([]);
                return;
            }

            const current = await db.get<DirtySyncSection[]>(DIRTY_SYNC_KEY, []);
            const remove = new Set(sections);
            await writeSections(current.filter(section => !remove.has(section)));
        });
    },

    eventName: DIRTY_SYNC_EVENT,
};
