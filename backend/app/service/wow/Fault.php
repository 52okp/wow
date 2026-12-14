<?php
declare(strict_types=1);
namespace app\service\wow;
final class Fault extends \RuntimeException
{
    public function __construct(public string $key, string $message, public int $status = 400) { parent::__construct($message); }
}
