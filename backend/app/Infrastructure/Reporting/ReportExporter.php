<?php

declare(strict_types=1);

namespace App\Infrastructure\Reporting;

use Dompdf\Dompdf;
use Dompdf\Options;
use RuntimeException;
use ZipArchive;

/**
 * Writes a report result as CSV, XLSX or PDF. The XLSX is a minimal valid
 * workbook (one sheet, inline strings and numbers) built with ZipArchive.
 * The PDF is a plain table: official printable layouts are open item 24, so
 * every PDF says the layout is pending validation.
 */
final class ReportExporter
{
    /**
     * @param  list<array{key: string, label: string}>  $columns
     * @param  list<array<string, mixed>>  $rows
     */
    public function csv(array $columns, array $rows): string
    {
        $handle = fopen('php://temp', 'r+');
        fputcsv($handle, array_map(static fn (array $c): string => $c['label'], $columns), escape: '\\');

        foreach ($rows as $row) {
            fputcsv($handle, array_map(static fn (array $c): string => self::cell($row[$c['key']] ?? null, true), $columns), escape: '\\');
        }

        rewind($handle);
        $csv = (string) stream_get_contents($handle);
        fclose($handle);

        return "\xEF\xBB\xBF".$csv;
    }

    /**
     * @param  list<array{key: string, label: string}>  $columns
     * @param  list<array<string, mixed>>  $rows
     */
    public function xlsx(string $title, array $columns, array $rows): string
    {
        $path = tempnam(sys_get_temp_dir(), 'bpms-xlsx');
        $zip = new ZipArchive;

        if ($zip->open($path, ZipArchive::OVERWRITE) !== true) {
            throw new RuntimeException('The workbook could not be created.');
        }

        $sheetRows = [array_map(static fn (array $c): string => $c['label'], $columns)];

        foreach ($rows as $row) {
            $sheetRows[] = array_map(static fn (array $c): mixed => $row[$c['key']] ?? null, $columns);
        }

        $xml = '';

        foreach ($sheetRows as $r => $values) {
            $xml .= '<row r="'.($r + 1).'">';

            foreach (array_values($values) as $c => $value) {
                $ref = self::column($c).($r + 1);
                $xml .= is_int($value) || is_float($value) || ($r > 0 && is_string($value) && preg_match('/^-?\d+(\.\d+)?$/', $value) === 1)
                    ? '<c r="'.$ref.'"><v>'.$value.'</v></c>'
                    : '<c r="'.$ref.'" t="inlineStr"><is><t xml:space="preserve">'.htmlspecialchars(self::cell($value, false), ENT_XML1).'</t></is></c>';
            }

            $xml .= '</row>';
        }

        $sheetName = htmlspecialchars(mb_substr(preg_replace('/[\\\\\/?*\[\]:]/', ' ', $title) ?? 'Report', 0, 31), ENT_XML1);
        $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
        $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
        $zip->addFromString('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="'.$sheetName.'" sheetId="1" r:id="rId1"/></sheets></workbook>');
        $zip->addFromString('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
        $zip->addFromString('xl/worksheets/sheet1.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'.$xml.'</sheetData></worksheet>');
        $zip->close();
        $bytes = (string) file_get_contents($path);
        @unlink($path);

        return $bytes;
    }

    /**
     * @param  list<array{key: string, label: string}>  $columns
     * @param  list<array<string, mixed>>  $rows
     * @param  array<string, mixed>  $filters
     */
    public function pdf(string $title, array $columns, array $rows, array $filters, string $runBy, string $runAt): string
    {
        $head = implode('', array_map(static fn (array $c): string => '<th>'.e($c['label']).'</th>', $columns));
        $body = '';

        foreach ($rows as $row) {
            $body .= '<tr>'.implode('', array_map(static fn (array $c): string => '<td>'.e(self::cell($row[$c['key']] ?? null, false)).'</td>', $columns)).'</tr>';
        }

        $filterText = $filters === [] ? 'none' : implode(', ', array_map(static fn ($k, $v): string => $k.': '.(is_array($v) ? implode('/', $v) : $v), array_keys($filters), $filters));
        $html = '<html><head><meta charset="utf-8"><style>body{font-family:DejaVu Sans,sans-serif;font-size:9px}h1{font-size:14px;margin:0 0 4px}p{margin:0 0 8px;color:#444}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:3px;text-align:left;vertical-align:top}th{background:#eee}</style></head><body>'
            .'<h1>'.e($title).'</h1><p>Bicol Regional Hospital and Medical Center — Procurement Management System. Run by '.e($runBy).' on '.e($runAt).'. Filters: '.e($filterText).'. '.count($rows).' row(s). Official layout pending validation.</p>'
            .'<table><thead><tr>'.$head.'</tr></thead><tbody>'.$body.'</tbody></table></body></html>';

        $options = new Options;
        $options->set('isRemoteEnabled', false);
        $options->set('isPhpEnabled', false);
        $dompdf = new Dompdf($options);
        $dompdf->loadHtml($html);
        $dompdf->setPaper('A4', count($columns) > 6 ? 'landscape' : 'portrait');
        $dompdf->render();

        return (string) $dompdf->output();
    }

    private static function cell(mixed $value, bool $guardFormula): string
    {
        $text = match (true) {
            $value === null => '',
            is_bool($value) => $value ? 'Yes' : 'No',
            is_array($value) => implode('; ', array_map(static fn ($v): string => is_array($v) ? json_encode($v) : (string) $v, $value)),
            // Timestamps are stored in UTC; exports show Philippine time, with the offset so the value stays exact.
            is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/', $value) === 1 => \Carbon\CarbonImmutable::parse($value)->setTimezone('Asia/Manila')->format('Y-m-d H:i:sP'),
            default => (string) $value,
        };

        // Spreadsheet formula injection: a cell starting with = + - @ is shown as text.
        return $guardFormula && $text !== '' && in_array($text[0], ['=', '+', '-', '@'], true) && ! is_numeric($text) ? "'".$text : $text;
    }

    private static function column(int $index): string
    {
        $name = '';

        for ($index++; $index > 0; $index = intdiv($index - 1, 26)) {
            $name = chr(65 + (($index - 1) % 26)).$name;
        }

        return $name;
    }
}
