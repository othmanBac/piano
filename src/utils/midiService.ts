import { MidiDeviceInfo } from '../types/piano';

export interface MidiCallbacks {
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff: (midi: number) => void;
  onControlChange: (cc: number, normalizedValue: number) => void;
  onDevicesChanged: (inputs: MidiDeviceInfo[], outputs: MidiDeviceInfo[]) => void;
}

class WebMidiService {
  private access: MIDIAccess | null = null;
  private callbacks: MidiCallbacks | null = null;
  private selectedInputId: string = 'all';
  private selectedOutputId: string = 'none';
  private supported =
    typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';

  public isSupported(): boolean {
    return this.supported;
  }

  public async connect(callbacks: MidiCallbacks): Promise<{ ok: boolean; reason?: string }> {
    this.callbacks = callbacks;
    if (!this.supported) {
      return { ok: false, reason: 'Web MIDI API is not supported in this browser.' };
    }

    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.bindPorts();
      this.access.onstatechange = () => {
        this.bindPorts();
      };
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        reason: err instanceof Error ? err.message : 'MIDI access permission denied.',
      };
    }
  }

  public setSelectedInput(id: string) {
    this.selectedInputId = id;
    this.bindPorts();
  }

  public setSelectedOutput(id: string) {
    this.selectedOutputId = id;
  }

  public sendNoteOn(midi: number, velocity: number) {
    if (!this.access || this.selectedOutputId === 'none') return;
    const output = this.access.outputs.get(this.selectedOutputId);
    if (!output) return;
    const velByte = Math.max(1, Math.min(127, Math.round(velocity * 127)));
    output.send([0x90, Math.max(0, Math.min(127, midi)), velByte]);
  }

  public sendNoteOff(midi: number) {
    if (!this.access || this.selectedOutputId === 'none') return;
    const output = this.access.outputs.get(this.selectedOutputId);
    if (!output) return;
    output.send([0x80, Math.max(0, Math.min(127, midi)), 0]);
  }

  private bindPorts() {
    if (!this.access) return;
    const inputs: MidiDeviceInfo[] = [];
    const outputs: MidiDeviceInfo[] = [];

    this.access.inputs.forEach((input) => {
      inputs.push({
        id: input.id,
        name: input.name || 'MIDI Input',
        manufacturer: input.manufacturer || 'Generic',
        state: input.state,
      });

      if (this.selectedInputId === 'all' || this.selectedInputId === input.id) {
        input.onmidimessage = (msg) => this.handleMidiMessage(msg);
      } else {
        input.onmidimessage = null;
      }
    });

    this.access.outputs.forEach((output) => {
      outputs.push({
        id: output.id,
        name: output.name || 'MIDI Output',
        manufacturer: output.manufacturer || 'Generic',
        state: output.state,
      });
    });

    this.callbacks?.onDevicesChanged(inputs, outputs);
  }

  private handleMidiMessage(event: MIDIMessageEvent) {
    if (!event.data || event.data.length < 2 || !this.callbacks) return;
    const status = event.data[0] & 0xf0;
    const data1 = event.data[1];
    const data2 = event.data.length > 2 ? event.data[2] : 0;

    if (status === 0x90 && data2 > 0) {
      this.callbacks.onNoteOn(data1, data2 / 127);
    } else if (status === 0x80 || (status === 0x90 && data2 === 0)) {
      this.callbacks.onNoteOff(data1);
    } else if (status === 0xb0) {
      this.callbacks.onControlChange(data1, data2 / 127);
    }
  }
}

export const midiService = new WebMidiService();
