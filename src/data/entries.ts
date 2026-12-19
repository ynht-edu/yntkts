export interface Entry {
  title: string;
  what: string;
  path: string;
}

export const entries: Entry[] = [
  { title: "Product booklet", what: "read online, print, or view in AR", path: "booklet/" },
  { title: "Booklet in AR", what: "point your phone at pages 03, 13, 14", path: "booklet/ar/" },
  { title: "In your room", what: "everything at real size", path: "booklet/ar/room.html" },
];
