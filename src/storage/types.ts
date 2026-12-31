/** What the rest of the extension knows about a place that stores rooms. */
export interface StoragePlugin {
  id: string;
  /** Asks the user for access and for a folder. Only works right after a click. */
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  isConnected(): Promise<boolean>;
  /** IDs for files that do not exist yet: saving twice with the same ID never makes two files. */
  newIds(count: number): Promise<string[]>;
  save(file: StoredFile): Promise<void>;
  /** Writes a document that the apps of the storage can open, from HTML, and gives its ID: such documents can't have one before. */
  saveDocument(file: { id: string | null; name: string; folder: string; html: string; marks?: Record<string, string> }): Promise<string>;
  /** The document of a room that was made to be shared, if there is one. Another computer finds it too. */
  shared(room: string): Promise<SharedDocument | null>;
  /** From here on, anyone who has the address of the document can read it. */
  share(document: string): Promise<void>;
  /** Closes the links of a room, also those of documents in the trash, and gives the IDs of its documents. */
  unshare(room: string): Promise<string[]>;
  /** Where the rooms go now: changes when the user picks another folder or account. */
  place(): Promise<string | null>;
  /** The folders of rooms that are there already, with the ID of each of their files. */
  list(): Promise<StoredRoom[]>;
  read(id: string): Promise<string>;
  /** Moves it to the trash of the storage. A folder goes with all that is in it. */
  trash(id: string): Promise<void>;
}

export interface SharedDocument {
  id: string;
  isPublic: boolean;
  /** How many answers of the room it has. */
  answers: number;
}

export interface StoredRoom {
  folder: string;
  files: Record<string, string>;
}

export interface StoredFile {
  id: string;
  name: string;
  /** The folder it goes in; without it, the one the user chose. */
  folder?: string;
  /** Without text it is a folder. */
  text?: string;
}

export class StorageError extends Error {
  /** `sign-in`: the user has to connect again. `gone`: the file or folder is not there, or not ours. */
  constructor(readonly reason: 'sign-in' | 'cancelled' | 'gone' | 'full' | 'refused' | 'network', readonly detail = '') {
    super(`${reason} ${detail}`.trim());
  }
}
