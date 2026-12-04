import { PedalState } from '../types/piano';

type NoteListener = () => void;
type SongTimeListener = (timeSec: number) => void;
type PlayheadListener = (beat: number) => void;

class PerformanceNoteStore {
  public activeNotes = new Map<number, number>();
  public sustainedNotes = new Set<number>();
  public guidedNotes = new Set<number>();
  public pedals: PedalState = { damper: 0, soft: false, sostenuto: false };

  private songTime = 0;
  private playheadBeat = 0;

  private noteListeners = new Set<NoteListener>();
  private keyListeners = new Map<number, Set<NoteListener>>();
  private songTimeListeners = new Set<SongTimeListener>();
  private playheadListeners = new Set<PlayheadListener>();

  public subscribeAllNotes(cb: NoteListener): () => void {
    this.noteListeners.add(cb);
    return () => this.noteListeners.delete(cb);
  }

  public subscribeKey(midi: number, cb: NoteListener): () => void {
    let set = this.keyListeners.get(midi);
    if (!set) {
      set = new Set();
      this.keyListeners.set(midi, set);
    }
    set.add(cb);
    return () => {
      set?.delete(cb);
      if (set && set.size === 0) {
        this.keyListeners.delete(midi);
      }
    };
  }

  private emitKey(midi: number) {
    this.keyListeners.get(midi)?.forEach((cb) => cb());
  }

  private emitAllNotes() {
    this.noteListeners.forEach((cb) => cb());
  }

  public setNoteOn(midi: number, velocity: number) {
    this.activeNotes.set(midi, velocity);
    const hadSustained = this.sustainedNotes.delete(midi);
    if (hadSustained || true) {
      this.emitKey(midi);
    }
    this.emitAllNotes();
  }

  public setNoteOff(midi: number) {
    const existed = this.activeNotes.delete(midi);
    let sustainChanged = false;
    if (this.pedals.damper >= 0.25 || this.pedals.sostenuto) {
      if (!this.sustainedNotes.has(midi)) {
        this.sustainedNotes.add(midi);
        sustainChanged = true;
      }
    }
    if (existed || sustainChanged) {
      this.emitKey(midi);
      this.emitAllNotes();
    }
  }

  public setPedals(next: PedalState) {
    this.pedals = next;
    if (next.damper < 0.25 && !next.sostenuto && this.sustainedNotes.size > 0) {
      const cleared = Array.from(this.sustainedNotes);
      this.sustainedNotes.clear();
      for (const m of cleared) this.emitKey(m);
    }
    this.emitAllNotes();
  }

  public setGuidedNotes(nextSet: Set<number>) {
    const prev = this.guidedNotes;
    const changed: number[] = [];
    for (const m of prev) {
      if (!nextSet.has(m)) changed.push(m);
    }
    for (const m of nextSet) {
      if (!prev.has(m)) changed.push(m);
    }
    if (changed.length === 0) return;
    this.guidedNotes = nextSet;
    for (const m of changed) this.emitKey(m);
    this.emitAllNotes();
  }

  public clearAllActiveAndSustained() {
    const touched = new Set<number>([
      ...this.activeNotes.keys(),
      ...this.sustainedNotes.values(),
    ]);
    if (touched.size === 0) return;
    this.activeNotes.clear();
    this.sustainedNotes.clear();
    for (const m of touched) this.emitKey(m);
    this.emitAllNotes();
  }

  public getSongTime(): number {
    return this.songTime;
  }

  public setSongTime(timeSec: number) {
    this.songTime = timeSec;
    this.songTimeListeners.forEach((cb) => cb(timeSec));
  }

  public subscribeSongTime(cb: SongTimeListener): () => void {
    this.songTimeListeners.add(cb);
    return () => this.songTimeListeners.delete(cb);
  }

  public getPlayheadBeat(): number {
    return this.playheadBeat;
  }

  public setPlayheadBeat(beat: number) {
    this.playheadBeat = beat;
    this.playheadListeners.forEach((cb) => cb(beat));
  }

  public subscribePlayheadBeat(cb: PlayheadListener): () => void {
    this.playheadListeners.add(cb);
    return () => this.playheadListeners.delete(cb);
  }
}

export const noteStore = new PerformanceNoteStore();
