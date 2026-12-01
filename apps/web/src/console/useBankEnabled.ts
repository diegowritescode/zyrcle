import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** Whether the server keeps bank accounts (docs/adr/0052): without its key it cannot store, show
 * or change one. The public forms' options say so; `undefined` while that is loading. */
export function useBankEnabled(): boolean | undefined {
    const options = useQuery({ queryKey: ["request-options"], queryFn: api.requestOptions, staleTime: 5 * 60_000 });
    return options.data?.bank;
}
