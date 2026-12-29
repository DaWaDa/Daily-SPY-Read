import { argValue, hasFlag, loadConfig, parseTickers } from './data/config';
import { backfill, updateArchive } from './data/pipeline';
import { rebuildDatabase } from './data/sqlite';
import { generateReports, reportsAreCurrent } from './report/buildReport';
import { writeSampleReports } from './report/sample';

function tickersFromArgv(argv: string[]): string[] {
  const config = loadConfig();
  return parseTickers(argValue(argv, 'tickers'), config.tickers);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const command = argv[0];
  const tickers = tickersFromArgv(argv);
  const daysRaw = argValue(argv, 'days');
  const days = daysRaw ? Number(daysRaw) : undefined;

  if (command === 'backfill') {
    await backfill({ tickers, days });
    return;
  }
  if (command === 'update') {
    await updateArchive({ tickers, days });
    return;
  }
  if (command === 'rebuild-db') {
    const rebuilt = rebuildDatabase(process.cwd());
    console.log(`Rebuilt market.db with ${rebuilt.bars5m} five-minute bars for ${rebuilt.tickers.join(', ') || 'no tickers'}.`);
    return;
  }
  if (command === 'generate-report') {
    if (hasFlag(argv, 'if-needed') && reportsAreCurrent({ tickers })) {
      console.log('Reports are already current for this forecast and these market bars. Keeping the published snapshot.');
      return;
    }
    await generateReports({ tickers, skipNetwork: hasFlag(argv, 'skip-network') });
    return;
  }
  if (command === 'sample-report') {
    await writeSampleReports();
    console.log('Wrote sample reports to public/reports.');
    return;
  }

  console.log(`Usage:
  tsx src/cli.ts backfill [--tickers SPY,QQQ] [--days 365]
  tsx src/cli.ts update [--tickers SPY,QQQ]
  tsx src/cli.ts rebuild-db
  tsx src/cli.ts generate-report [--tickers SPY,QQQ] [--skip-network]
  tsx src/cli.ts sample-report`);
  process.exit(command ? 1 : 0);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
