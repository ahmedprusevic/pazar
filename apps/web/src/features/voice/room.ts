import { LIMITS, type Pose } from "@pazar/shared";
import type { RemoteAudioTrack, RemoteTrackPublication, Room } from "livekit-client";

const HEAD_HEIGHT = 1.6;
const FULL_VOLUME_WITHIN = 2;

export interface VoiceRoomEvents {
  onDisconnected(): void;
  onSpeaking(ids: ReadonlySet<string>): void;
}

/** The voice connection, without any opinion on who should be heard. */
export interface VoiceRoom {
  connect(url: string, token: string): Promise<void>;
  setMicrophone(on: boolean): Promise<void>;
  /** People whose microphone is on right now. */
  openMicrophones(): string[];
  setHeard(id: string, on: boolean): void;
  /** People whose sound is actually arriving. */
  heardNow(): string[];
  place(id: string, pose: Pose): void;
  moveListener(pose: Pose, facing: number): void;
  close(): void;
}

export class LiveKitVoiceRoom implements VoiceRoom {
  #events: VoiceRoomEvents;
  #room: Room | null = null;
  #closed = false;
  #audio = new AudioContext();
  #panners = new Map<string, PannerNode>();
  #stop = new AbortController();

  constructor(events: VoiceRoomEvents) {
    this.#events = events;
    // Browsers keep sound off until the person touches the page.
    const resume = () => {
      if (this.#audio.state !== "running") void this.#audio.resume().catch(() => {});
    };
    for (const type of ["pointerup", "keydown", "touchend"]) {
      window.addEventListener(type, resume, { signal: this.#stop.signal });
    }
    resume();
  }

  async connect(url: string, token: string): Promise<void> {
    const { Room, RoomEvent, Track } = await import("livekit-client");
    if (this.#closed) return;
    const room = new Room({
      webAudioMix: { audioContext: this.#audio },
      audioCaptureDefaults: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    this.#room = room;
    room.on(RoomEvent.TrackSubscribed, (track, _publication, participant) => {
      if (track.kind !== Track.Kind.Audio) return;
      const audio = track as RemoteAudioTrack;
      const panner = new PannerNode(this.#audio, {
        panningModel: "equalpower",
        distanceModel: "linear",
        refDistance: FULL_VOLUME_WITHIN,
        maxDistance: LIMITS.voiceRadius,
        rolloffFactor: 1,
      });
      this.#panners.set(participant.identity, panner);
      audio.setWebAudioPlugins([panner]);
      audio.attach();
    });
    room.on(RoomEvent.TrackUnsubscribed, (track, _publication, participant) => {
      for (const element of track.detach()) element.remove();
      this.#panners.get(participant.identity)?.disconnect();
      this.#panners.delete(participant.identity);
    });
    room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
      this.#events.onSpeaking(new Set(speakers.map((s) => s.identity)));
    });
    await room.connect(url, token, { autoSubscribe: false });
    // Only a connection that once worked can be lost. A failed attempt throws above.
    room.on(RoomEvent.Disconnected, () => {
      if (!this.#closed) this.#events.onDisconnected();
    });
    if (this.#closed) void room.disconnect();
  }

  async setMicrophone(on: boolean): Promise<void> {
    await this.#room?.localParticipant.setMicrophoneEnabled(on);
  }

  openMicrophones(): string[] {
    const people = this.#room?.remoteParticipants.values() ?? [];
    return [...people].filter((p) => p.isMicrophoneEnabled).map((p) => p.identity);
  }

  setHeard(id: string, on: boolean): void {
    for (const publication of this.#publications(id)) {
      if (publication.isDesired !== on) publication.setSubscribed(on);
    }
  }

  heardNow(): string[] {
    return [...this.#panners.keys()];
  }

  place(id: string, pose: Pose): void {
    const panner = this.#panners.get(id);
    if (!panner) return;
    panner.positionX.value = pose.x;
    panner.positionY.value = pose.y + HEAD_HEIGHT;
    panner.positionZ.value = pose.z;
  }

  moveListener(pose: Pose, facing: number): void {
    const { listener } = this.#audio;
    const [x, y, z] = [pose.x, pose.y + HEAD_HEIGHT, pose.z];
    const [forwardX, forwardZ] = [Math.sin(facing), Math.cos(facing)];
    if (!listener.positionX) {
      // Older Firefox has only the previous form of this interface.
      listener.setPosition(x, y, z);
      listener.setOrientation(forwardX, 0, forwardZ, 0, 1, 0);
      return;
    }
    listener.positionX.value = x;
    listener.positionY.value = y;
    listener.positionZ.value = z;
    listener.forwardX.value = forwardX;
    listener.forwardY.value = 0;
    listener.forwardZ.value = forwardZ;
  }

  close(): void {
    if (this.#closed) return;
    this.#closed = true;
    this.#stop.abort();
    void this.#room?.disconnect();
    void this.#audio.close().catch(() => {});
  }

  #publications(id: string): RemoteTrackPublication[] {
    const person = this.#room?.remoteParticipants.get(id);
    return person ? [...person.audioTrackPublications.values()] : [];
  }
}
