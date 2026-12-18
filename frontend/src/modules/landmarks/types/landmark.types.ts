export interface Landmark {
  id: number;
  name: string;
  description: string;
  fullDescription?: string | null;
  architectureStyle?: string | null;
  buildYear?: number | null;
  photoUrl?: string | null;
  category?: string | null;
  latitude: number;
  longitude: number;
}