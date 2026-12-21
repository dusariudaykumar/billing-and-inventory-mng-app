import { Loader } from '@/components/loader/loader';
import { LoaderProvider, useLoading } from '@/context/loader-provider';
import StoreProvider from '@/context/store-provider';
import type { AppPropsWithLayout } from '@/types/page-layout';
import { Toaster } from 'sonner';
import '../styles/globals.css';

function AppLoader() {
  const { isLoading } = useLoading();

  return isLoading ? <Loader /> : null;
}

export default function App({ Component, pageProps }: AppPropsWithLayout) {
  const getLayout = Component.getLayout ?? ((page) => page);

  return (
    <StoreProvider>
      <LoaderProvider>
        <AppLoader />
        {getLayout(<Component {...pageProps} />)}
        <Toaster richColors />
      </LoaderProvider>
    </StoreProvider>
  );
}
