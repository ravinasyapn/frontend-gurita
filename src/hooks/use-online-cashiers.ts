import { useEffect, useState } from "react";
import { laporanApi } from "@/lib/kasir/api";

export type OnlineCashier = {
  id: string;
  name: string;
  device?: string;
  since: string;
};

export function useOnlineCashiers(): OnlineCashier[] {
  const [list, setList] = useState<OnlineCashier[]>([]);

  useEffect(() => {
    load();

    const interval = setInterval(load, 10000);

    return () => clearInterval(interval);

    async function load() {
      try {
        const data = await laporanApi.kasirOnline();

        setList(
          (data.kasir || []).map((k: any) => ({
            id: String(k.id_pengguna),
            name: k.nama_lengkap,
            device: "",
            since: k.terakhir_pakai,
          }))
        );
      } catch (e) {
        console.error(e);
      }
    }
  }, []);

  return list;
}