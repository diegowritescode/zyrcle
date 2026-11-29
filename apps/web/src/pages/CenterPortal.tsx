import { useQuery } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { CodeLogin } from "@/components/console/Login";
import { History } from "@/components/center/History";
import { NewPurchase } from "@/components/center/NewPurchase";
import { useCenter } from "@/center/context";
import { CenterSessionProvider } from "@/center/session";

/** The collection center portal (docs/adr/0048): the center's staff register what they bought
 * and follow it until it is paid. Made for a phone at the scale. */
const CenterPortal = () => (
    <CenterSessionProvider>
        <div className="min-h-screen flex flex-col">
            <Navbar />
            <PortalBody />
            <Footer />
        </div>
    </CenterSessionProvider>
);

function PortalBody() {
    const { token, api, signIn, signOut } = useCenter();
    const me = useQuery({ queryKey: ["center", "me", token], queryFn: api.me, enabled: token !== null, retry: false });

    return (
        <>
            <PageHeader title="Portal de centros de acopio" place={me.data?.center.name} />
            <main className="flex-grow bg-gray-50">
                <div className="container mx-auto px-4 py-8 max-w-3xl">
                    {!token ? (
                        <CodeLogin
                            title="Portal de centros de acopio"
                            description="Para el personal de los centros que compran el material de Zyrcle. Te enviamos un código a tu correo."
                            who="alguien de un centro de acopio"
                            idPrefix="center"
                            requestCode={api.requestCode}
                            login={api.login}
                            signIn={signIn}
                        />
                    ) : (
                        <div className="space-y-6">
                            <div className="flex items-center justify-between">
                                <p className="text-sm text-eco-forest/70">{me.data ? `Hola, ${me.data.name} · ${me.data.center.name}` : ""}</p>
                                <Button variant="ghost" size="sm" onClick={signOut}>
                                    <LogOut className="h-4 w-4 mr-1" /> Salir
                                </Button>
                            </div>
                            <NewPurchase />
                            <History />
                        </div>
                    )}
                </div>
            </main>
        </>
    );
}

export default CenterPortal;
