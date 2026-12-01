// A bank account's fields (docs/adr/0052), for the institutions' request form and the console. The
// number and the holder's ID are stored encrypted; the person is told so where they type them.
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { ACCOUNT_TYPES, HOLDER_ID_TYPES, type AccountType, type BankField, type BankForm, type HolderIdType } from "@/lib/bank";

export function BankFields({
    id,
    value,
    onChange,
    problems = {},
    large,
}: {
    /** Prefix of the inputs' ids: `${id}-number`, … */
    id: string;
    value: BankForm;
    onChange: (next: BankForm) => void;
    /** What is wrong with each field; shown under it. */
    problems?: Partial<Record<BankField, string>>;
    /** The public form's taller inputs. */
    large?: boolean;
}) {
    const set = <K extends BankField>(field: K, v: BankForm[K]) => onChange({ ...value, [field]: v });
    const input = cn(large && "h-12 rounded-xl text-base");
    const problem = (field: BankField) =>
        problems[field] ? (
            <p id={`${id}-${field}-problem`} className="text-sm text-red-700">
                {problems[field]}
            </p>
        ) : null;
    const described = (field: BankField) => (problems[field] ? { "aria-invalid": true, "aria-describedby": `${id}-${field}-problem` } : {});

    return (
        <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
                <Label htmlFor={`${id}-bank`}>Banco</Label>
                <Input id={`${id}-bank`} className={input} placeholder="Bancolombia" maxLength={80} autoComplete="off" value={value.bank} onChange={(e) => set("bank", e.target.value)} {...described("bank")} />
                {problem("bank")}
            </div>
            <div className="space-y-1.5">
                <Label id={`${id}-type-label`}>Tipo de cuenta</Label>
                <RadioGroup
                    aria-labelledby={`${id}-type-label`}
                    value={value.account_type}
                    onValueChange={(v) => set("account_type", v as AccountType)}
                    className={cn("flex flex-wrap gap-x-6 gap-y-2", large ? "min-h-12 items-center" : "min-h-10 items-center")}
                >
                    {(Object.keys(ACCOUNT_TYPES) as AccountType[]).map((t) => (
                        <div key={t} className="flex items-center gap-2">
                            <RadioGroupItem id={`${id}-type-${t}`} value={t} />
                            <Label htmlFor={`${id}-type-${t}`} className="font-normal">
                                {ACCOUNT_TYPES[t]}
                            </Label>
                        </div>
                    ))}
                </RadioGroup>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor={`${id}-number`}>Número de cuenta</Label>
                <Input
                    id={`${id}-number`}
                    className={cn(input, "font-mono")}
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={40}
                    value={value.number}
                    onChange={(e) => set("number", e.target.value)}
                    {...described("number")}
                />
                {problem("number")}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor={`${id}-holder_name`}>Titular de la cuenta</Label>
                <Input
                    id={`${id}-holder_name`}
                    className={input}
                    placeholder="A nombre de quién está"
                    maxLength={200}
                    autoComplete="off"
                    value={value.holder_name}
                    onChange={(e) => set("holder_name", e.target.value)}
                    {...described("holder_name")}
                />
                {problem("holder_name")}
            </div>
            <div className="space-y-1.5">
                <Label id={`${id}-idtype-label`}>Documento del titular</Label>
                <Select value={value.holder_id_type} onValueChange={(v) => set("holder_id_type", v as HolderIdType)}>
                    <SelectTrigger className={input} aria-labelledby={`${id}-idtype-label`}>
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {(Object.keys(HOLDER_ID_TYPES) as HolderIdType[]).map((t) => (
                            <SelectItem key={t} value={t}>
                                {HOLDER_ID_TYPES[t]}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <div className="space-y-1.5">
                <Label htmlFor={`${id}-holder_id`}>Número del documento</Label>
                <Input
                    id={`${id}-holder_id`}
                    className={cn(input, "font-mono")}
                    autoComplete="off"
                    maxLength={30}
                    value={value.holder_id}
                    onChange={(e) => set("holder_id", e.target.value)}
                    {...described("holder_id")}
                />
                {problem("holder_id")}
            </div>
        </div>
    );
}
