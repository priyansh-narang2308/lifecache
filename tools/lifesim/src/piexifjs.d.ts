declare module "piexifjs" {
  type IfdDict = Record<number, unknown>;
  interface ExifDict {
    "0th"?: IfdDict;
    Exif?: IfdDict;
    GPS?: IfdDict;
    "1st"?: IfdDict;
    thumbnail?: string | null;
  }
  const piexif: {
    ImageIFD: Record<string, number>;
    ExifIFD: Record<string, number>;
    GPSIFD: Record<string, number>;
    GPSHelper: { degToDmsRational(deg: number): [number, number][] };
    dump(exif: ExifDict): string;
    insert(exifBytes: string, jpeg: string): string;
    load(jpeg: string): ExifDict;
  };
  export default piexif;
}
