import type { RequestKind } from '@kromatv/client/requests';
import { Table } from '@kromatv/module-sdk';
import { Box, Row, Text, useBreakpoint } from '@kromatv/ui/kit';
import { FileVerdict } from './file-verdict.component';
import { fileName, fileUnit } from './judged-file';
import { QualityPill } from './judgement-pills.component';
import type { Evaluation, JudgedFile } from './judgement-schemas';
import type { QualityGoal } from './quality-target';

export function FileRow({
  kind,
  file,
  goal,
}: Readonly<{ kind: RequestKind; file: JudgedFile; goal: QualityGoal | null }>) {
  const narrow = useBreakpoint() === 'base';
  return (
    <Table.Row>
      <Table.Cell>
        <Box minW={0} gap={4}>
          <FileName file={file} />
          {narrow ? <StackedHolding file={file} /> : null}
        </Box>
      </Table.Cell>
      {kind === 'show' ? (
        <Table.Cell>
          <Text variant="meta" color="textDim">
            {fileUnit(file)}
          </Text>
        </Table.Cell>
      ) : null}
      <Table.Cell>
        <Holding evaluation={file.evaluation} />
      </Table.Cell>
      <Table.Cell>
        <FileVerdict file={file} goal={goal} />
      </Table.Cell>
    </Table.Row>
  );
}

function FileName({ file }: Readonly<{ file: JudgedFile }>) {
  return (
    <>
      <Text variant="meta" lines={1}>
        {fileName(file)}
      </Text>
      {file.release ? (
        <Text variant="meta" color="textDim" lines={1}>
          {file.release}
        </Text>
      ) : null}
    </>
  );
}

function StackedHolding({ file }: Readonly<{ file: JudgedFile }>) {
  const unit = fileUnit(file);
  return (
    <Row wrap gap={6} align="center">
      {unit ? (
        <Text variant="meta" color="info">
          {unit}
        </Text>
      ) : null}
      <Holding evaluation={file.evaluation} />
    </Row>
  );
}

function Holding({ evaluation }: Readonly<{ evaluation: Evaluation }>) {
  const scored = evaluation.formats.filter((format) => format.score !== 0);
  return (
    <Row wrap gap={6} align="center">
      <QualityPill quality={evaluation.quality} allowed={evaluation.qualityRank != null} />
      {scored.map((format) => (
        <FormatChip key={format.id} format={format} />
      ))}
    </Row>
  );
}

function FormatChip({ format }: Readonly<{ format: Evaluation['formats'][number] }>) {
  const wanted = format.score > 0;
  return (
    <Row radius="pill" bg={wanted ? 'tint/8' : 'danger/10'} px={8} py={2}>
      <Text variant="meta" color={wanted ? 'text' : 'dangerHover'} lines={1}>
        {format.name}
      </Text>
    </Row>
  );
}
