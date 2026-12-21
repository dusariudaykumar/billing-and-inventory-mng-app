import Layout from 'components/layout';
import type { NextPageWithLayout } from '@/types/page-layout';
import ArrowLink from 'components/links/ArrowLink';
import Seo from 'components/seo';
import { RiAlarmWarningFill } from 'react-icons/ri';

const NotFoundPage: NextPageWithLayout = () => {
  return (
    <>
      <Seo templateTitle='Not Found' />

      <main>
        <section className='bg-white'>
          <div className='layout flex min-h-screen flex-col items-center justify-center text-center text-black'>
            <RiAlarmWarningFill
              size={60}
              className='drop-shadow-glow animate-flicker text-red-500'
            />
            <h1 className='mt-8 text-4xl md:text-6xl'>Page Not Found</h1>
            <ArrowLink className='mt-4 md:text-lg' href='/'>
              Back to Home
            </ArrowLink>
          </div>
        </section>
      </main>
    </>
  );
};

NotFoundPage.getLayout = (page) => <Layout>{page}</Layout>;

export default NotFoundPage;
