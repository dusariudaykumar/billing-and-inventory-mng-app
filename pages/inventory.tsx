import InventoryTable from '@/components/inventory/inventory-table';
import Layout from 'components/layout';
import type { NextPageWithLayout } from '@/types/page-layout';
import Seo from 'components/seo';

const Page: NextPageWithLayout = () => {
  return (
    <>
      <Seo />
      <InventoryTable />
    </>
  );
};

Page.getLayout = (page) => <Layout>{page}</Layout>;

export default Page;
